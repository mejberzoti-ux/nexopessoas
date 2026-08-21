from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, Request, Response, HTTPException, Depends, Header, Query
from fastapi.responses import RedirectResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
import os
import re
import json
import base64
import logging
import uuid
import requests
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import secrets
import stripe
import io
import asyncio
import resend
import pypdf
from zoneinfo import ZoneInfo
from pywebpush import webpush, WebPushException
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfgen import canvas as pdf_canvas

# ---- Config ----
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or "sk_test_emergent"
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "")
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

ZAPSIGN_API_BASE = os.environ.get("ZAPSIGN_API_BASE", "https://sandbox.api.zapsign.com.br/api/v1").rstrip("/")
ZAPSIGN_API_TOKEN = os.environ.get("ZAPSIGN_API_TOKEN", "")
ZAPSIGN_WEBHOOK_SECRET = os.environ.get("ZAPSIGN_WEBHOOK_SECRET", "")

RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
if RESEND_API_KEY:
    resend.api_key = RESEND_API_KEY

VAPID_PUBLIC_KEY = os.environ.get("VAPID_PUBLIC_KEY", "")
VAPID_SUBJECT = os.environ.get("VAPID_SUBJECT", "mailto:contato@nexopessoas.com")
_vapid_b64 = os.environ.get("VAPID_PRIVATE_KEY_B64", "")
VAPID_PRIVATE_PEM = base64.b64decode(_vapid_b64).decode() if _vapid_b64 else ""

LINKEDIN_CLIENT_ID = os.environ.get("LINKEDIN_CLIENT_ID", "")
LINKEDIN_CLIENT_SECRET = os.environ.get("LINKEDIN_CLIENT_SECRET", "")
LINKEDIN_REDIRECT_URI = os.environ.get("LINKEDIN_REDIRECT_URI", "")

JWT_ALGORITHM = "HS256"
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")

app = FastAPI()
api_router = APIRouter(prefix="/api")
auth_router = APIRouter(prefix="/api/auth")


# ================= AUTH HELPERS =================
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]


def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email,
               "exp": datetime.now(timezone.utc) + timedelta(minutes=15), "type": "access"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "refresh"}
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def set_auth_cookies(response: Response, access: str, refresh: str):
    response.set_cookie("access_token", access, httponly=True, secure=True,
                        samesite="none", max_age=900, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=True,
                        samesite="none", max_age=604800, path="/")


def serialize_user(user: dict) -> dict:
    user = dict(user)
    user["id"] = str(user.pop("_id"))
    user.pop("password_hash", None)
    for k, v in list(user.items()):
        if isinstance(v, datetime):
            user[k] = v.isoformat()
    return user


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Não autenticado")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Tipo de token inválido")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="Usuário não encontrado")
        return serialize_user(user)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Sessão expirada")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token inválido")


def require_role(*roles):
    async def dep(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Acesso negado para o seu perfil")
        return user
    return dep


def company_id_of(user: dict) -> str:
    # company user -> own id; employee -> linked company_id
    return user["id"] if user["role"] == "company" else user.get("company_id")


# ================= AUTH MODELS =================
class RegisterInput(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    role: str = Field(default="candidate")


class LoginInput(BaseModel):
    email: EmailStr
    password: str


# ================= AUTH ENDPOINTS =================
async def check_lockout(identifier: str):
    rec = await db.login_attempts.find_one({"identifier": identifier})
    if rec and rec.get("count", 0) >= 5:
        locked_until = rec.get("locked_until")
        if locked_until and datetime.now(timezone.utc) < datetime.fromisoformat(locked_until):
            raise HTTPException(status_code=429, detail="Muitas tentativas. Tente novamente em 15 minutos.")


async def register_fail(identifier: str):
    locked_until = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
    await db.login_attempts.update_one(
        {"identifier": identifier},
        {"$inc": {"count": 1}, "$set": {"locked_until": locked_until}}, upsert=True)


@auth_router.post("/register")
async def register(data: RegisterInput, response: Response):
    email = data.email.lower()
    if data.role not in ("candidate", "company"):
        raise HTTPException(status_code=400, detail="Perfil inválido")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="E-mail já cadastrado")
    doc = {"email": email, "password_hash": hash_password(data.password),
           "name": data.name, "role": data.role, "auth_provider": "password",
           "created_at": datetime.now(timezone.utc)}
    result = await db.users.insert_one(doc)
    uid = str(result.inserted_id)
    set_auth_cookies(response, create_access_token(uid, email), create_refresh_token(uid))
    doc["_id"] = result.inserted_id
    return serialize_user(doc)


@auth_router.post("/login")
async def login(data: LoginInput, request: Request, response: Response):
    email = data.email.lower()
    fwd = request.headers.get("x-forwarded-for", "")
    ip = fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")
    identifier = f"{ip}:{email}"
    await check_lockout(identifier)
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash") or not verify_password(data.password, user["password_hash"]):
        await register_fail(identifier)
        raise HTTPException(status_code=401, detail="E-mail ou senha inválidos")
    await db.login_attempts.delete_one({"identifier": identifier})
    uid = str(user["_id"])
    set_auth_cookies(response, create_access_token(uid, email), create_refresh_token(uid))
    return serialize_user(user)


@auth_router.post("/logout")
async def logout(response: Response, user: dict = Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"message": "Sessão encerrada"}


@auth_router.get("/me")
async def me(user: dict = Depends(get_current_user)):
    return user


@auth_router.post("/refresh")
async def refresh(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="Sem refresh token")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Tipo de token inválido")
        uid = payload["sub"]
        user = await db.users.find_one({"_id": ObjectId(uid)})
        if not user:
            raise HTTPException(status_code=401, detail="Usuário não encontrado")
        response.set_cookie("access_token", create_access_token(uid, user["email"]),
                            httponly=True, secure=True, samesite="none", max_age=900, path="/")
        return {"message": "Token renovado"}
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Refresh token inválido")


@auth_router.get("/providers")
async def auth_providers():
    return {"providers": [
        {"id": "google", "name": "Google", "enabled": False, "reason": "Aguardando configuração"},
        {"id": "linkedin", "name": "LinkedIn", "enabled": bool(os.environ.get("LINKEDIN_CLIENT_ID")),
         "reason": "Aguardando credenciais do app LinkedIn"},
    ]}


@api_router.get("/")
async def root():
    return {"message": "Nexo Pessoas API"}


# ================= PLANS =================
PLANS = [
    {"id": "basico", "name": "Básico", "tagline": "Para começar a recrutar com inteligência",
     "features": ["Até 3 vagas ativas", "2 usuários", "Busca básica de currículos",
                  "Análise de aderência por IA (limitada)", "1 jogo avaliativo",
                  "Descrição de vaga assistida por IA", "Suporte por e-mail"],
     "prices": {"mensal": {"lookup_key": "basico_mensal", "amount": 199.00},
                "anual": {"lookup_key": "basico_anual", "amount": 1990.00},
                "bianual": {"lookup_key": "basico_bianual", "amount": 3582.00}}},
    {"id": "intermediario", "name": "Intermediário", "tagline": "Para times de RH em crescimento",
     "highlight": True,
     "features": ["Até 15 vagas ativas", "10 usuários", "Busca avançada (filtros + tags)",
                  "Análise de aderência por IA completa", "Vários jogos avaliativos",
                  "Workflow personalizável", "Admissão digital + assinatura eletrônica",
                  "Ponto facial + geolocalização (add-on)", "Dashboards avançados", "Suporte prioritário"],
     "prices": {"mensal": {"lookup_key": "inter_mensal", "amount": 499.00},
                "anual": {"lookup_key": "inter_anual", "amount": 4990.00},
                "bianual": {"lookup_key": "inter_bianual", "amount": 8982.00}}},
    {"id": "avancado", "name": "Avançado", "tagline": "Ecossistema completo de talentos",
     "features": ["Vagas ilimitadas", "Usuários ilimitados", "Busca avançada + recomendações IA",
                  "IA completa + comparação e ranking", "Todos os jogos + testes técnicos",
                  "Automações no workflow", "Admissão digital + assinatura",
                  "Ponto facial + geolocalização incluso", "People Analytics",
                  "Integrações / API / SSO", "Suporte dedicado (SLA)"],
     "prices": {"mensal": {"lookup_key": "avancado_mensal", "amount": 999.00},
                "anual": {"lookup_key": "avancado_anual", "amount": 9990.00},
                "bianual": {"lookup_key": "avancado_bianual", "amount": 17982.00}}},
]


@api_router.get("/plans")
async def get_plans():
    return {"plans": PLANS}


# ================= OBJECT STORAGE =================
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "nexopessoas"
storage_key = None


def init_storage(force: bool = False):
    global storage_key
    if storage_key and not force:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_LLM_KEY}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": key, "Content-Type": content_type},
                        data=data, timeout=120)
    if resp.status_code == 404:
        key = init_storage(force=True)
        resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                            headers={"X-Storage-Key": key, "Content-Type": content_type},
                            data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    key = init_storage()
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    if resp.status_code == 404:
        key = init_storage(force=True)
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


def strip_b64(s: str) -> str:
    if not s:
        return ""
    return s.split(",", 1)[1] if s.startswith("data:") else s


def save_image_b64(user_id: str, b64: str, kind: str) -> str:
    raw = base64.b64decode(strip_b64(b64))
    path = f"{APP_NAME}/{kind}/{user_id}/{uuid.uuid4()}.jpg"
    put_object(path, raw, "image/jpeg")
    return path


# ================= AI HELPERS =================
def _extract_json(text: str):
    text = (text if isinstance(text, str) else str(text)).strip()
    m = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if m:
        text = m.group(1).strip()
    else:
        s, e = text.find("{"), text.rfind("}")
        a, b = text.find("["), text.rfind("]")
        if a != -1 and (s == -1 or a < s):
            text = text[a:b + 1]
        elif s != -1:
            text = text[s:e + 1]
    return json.loads(text)


async def ai_json(system: str, prompt: str, model=("anthropic", "claude-sonnet-4-6")):
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=str(uuid.uuid4()),
                   system_message=system).with_model(*model)
    resp = await chat.send_message(UserMessage(text=prompt))
    text = resp if isinstance(resp, str) else getattr(resp, "text", str(resp))
    return _extract_json(text)


async def ai_vision_json(system: str, prompt: str, images_b64: list, model=("openai", "gpt-5.4")):
    from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
    chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=str(uuid.uuid4()),
                   system_message=system).with_model(*model)
    contents = [ImageContent(image_base64=strip_b64(b)) for b in images_b64 if b]
    resp = await chat.send_message(UserMessage(text=prompt, file_contents=contents))
    text = resp if isinstance(resp, str) else getattr(resp, "text", str(resp))
    return _extract_json(text)


# ================= PLANS GATING =================
PLAN_LEVELS = {"basico": 1, "intermediario": 2, "avancado": 3}
LOOKUP_TO_PLAN = {
    "basico": "basico", "inter": "intermediario", "avancado": "avancado",
}


def plan_from_lookup(lookup_key: str) -> str:
    for prefix, plan in LOOKUP_TO_PLAN.items():
        if lookup_key.startswith(prefix):
            return plan
    return "basico"


def company_plan_level(user: dict) -> int:
    if user.get("plan_status") != "active":
        return 0
    return PLAN_LEVELS.get(user.get("plan", ""), 0)


async def set_company_plan(user_id: str, lookup_key: str):
    plan = plan_from_lookup(lookup_key)
    await db.users.update_one({"_id": ObjectId(user_id)},
                              {"$set": {"plan": plan, "plan_status": "active"}})


def resume_to_text(u: dict, r: dict) -> str:
    parts = [f"Nome: {u.get('name')}", f"Título: {r.get('headline','')}",
             f"Resumo: {r.get('summary','')}", f"Local: {r.get('location','')}",
             f"Modelo de trabalho: {r.get('work_mode','')}",
             f"Pretensão: {r.get('desired_salary','')}",
             f"Habilidades: {', '.join(r.get('skills',[]))}",
             f"Idiomas: {', '.join(r.get('languages',[]))}",
             "Experiências: " + " | ".join(r.get('experiences', [])),
             "Formação: " + " | ".join(r.get('education', []))]
    return "\n".join(parts)


def job_to_text(j: dict) -> str:
    return (f"Cargo: {j.get('title')}\nDescrição: {j.get('description','')}\n"
            f"Requisitos obrigatórios: {', '.join(j.get('requirements',[]))}\n"
            f"Desejáveis: {', '.join(j.get('desirables',[]))}\n"
            f"Local: {j.get('location','')} | Modelo: {j.get('work_mode','')} | "
            f"Senioridade: {j.get('seniority','')} | Faixa salarial: {j.get('salary_range','')}")


# ================= RESUME (candidate) =================
class ResumeInput(BaseModel):
    headline: str = ""
    summary: str = ""
    location: str = ""
    work_mode: str = ""
    desired_salary: str = ""
    skills: List[str] = []
    languages: List[str] = []
    experiences: List[str] = []
    education: List[str] = []


@api_router.get("/resume/me")
async def get_my_resume(user: dict = Depends(require_role("candidate"))):
    r = await db.resumes.find_one({"user_id": user["id"]}, {"_id": 0})
    return r or {}


@api_router.put("/resume/me")
async def upsert_my_resume(data: ResumeInput, user: dict = Depends(require_role("candidate"))):
    doc = data.model_dump()
    doc["user_id"] = user["id"]
    doc["candidate_name"] = user["name"]
    doc["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.resumes.update_one({"user_id": user["id"]}, {"$set": doc}, upsert=True)
    return {"message": "Currículo salvo", "resume": doc}


# ===== Importação de currículo (PDF) + LinkedIn =====
def _extract_pdf_text(raw: bytes) -> str:
    import io as _io
    reader = pypdf.PdfReader(_io.BytesIO(raw))
    return "\n".join((p.extract_text() or "") for p in reader.pages).strip()


class ResumeImportIn(BaseModel):
    file_base64: str
    filename: str = "curriculo.pdf"
    source: str = "pdf"  # pdf | linkedin_pdf


@api_router.post("/resume/import-pdf")
async def import_resume_pdf(data: ResumeImportIn, user: dict = Depends(require_role("candidate"))):
    # rate limit: máx 10 importações/hora
    since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    recent = await db.resume_imports.count_documents({"candidate_id": user["id"], "created_at": {"$gte": since}})
    if recent >= 10:
        raise HTTPException(429, "Muitas importações recentes. Tente novamente mais tarde.")
    b64 = data.file_base64.split(",")[-1]
    try:
        raw = base64.b64decode(b64)
    except Exception:
        raise HTTPException(400, "Arquivo inválido.")
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(400, "Arquivo muito grande (máx 5MB).")
    if len(raw) < 500 or raw[:5] != b"%PDF-":
        raise HTTPException(400, "Arquivo não é um PDF válido.")
    text = _extract_pdf_text(raw)
    if len(text) < 40:
        raise HTTPException(422, "Não foi possível ler o texto do PDF (pode ser uma imagem escaneada). Preencha manualmente.")
    ai = await ai_json(
        "Você extrai dados de currículos. Responda SOMENTE JSON válido, em português.",
        "Extraia do currículo abaixo um JSON com as chaves: full_name (str), email (str), phone (str), "
        "headline (str, cargo/título profissional), summary (str), location (str, cidade/estado), "
        "work_mode (str: presencial|hibrido|remoto ou vazio), skills (array de strings), "
        "languages (array), experiences (array de strings no formato 'Cargo — Empresa (período)'), "
        "education (array de strings 'Curso — Instituição (período)'). Use vazio quando não encontrar.\n\n"
        f"CURRÍCULO:\n{text[:8000]}")
    import_id = str(uuid.uuid4())
    await db.resume_imports.insert_one({
        "id": import_id, "candidate_id": user["id"], "file_name": data.filename,
        "import_type": "linkedin_pdf_export" if data.source == "linkedin_pdf" else "pdf_upload",
        "status": "extraido", "raw_extracted_json": ai,
        "created_at": datetime.now(timezone.utc).isoformat()})
    return {"message": "Currículo processado. Revise os dados antes de confirmar.",
            "importId": import_id, "extractedData": ai, "needsReview": True}


@api_router.post("/resume/import/{import_id}/confirm")
async def confirm_resume_import(import_id: str, data: ResumeInput, user: dict = Depends(require_role("candidate"))):
    imp = await db.resume_imports.find_one({"id": import_id, "candidate_id": user["id"]})
    if not imp:
        raise HTTPException(404, "Importação não encontrada")
    doc = data.model_dump()
    doc["user_id"] = user["id"]
    doc["candidate_name"] = user["name"]
    doc["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.resumes.update_one({"user_id": user["id"]}, {"$set": doc}, upsert=True)
    await db.resume_imports.update_one({"id": import_id}, {"$set": {"status": "revisado"}})
    return {"message": "Perfil atualizado com sucesso.", "resume": doc}


@api_router.delete("/resume/import/{import_id}")
async def delete_resume_import(import_id: str, user: dict = Depends(require_role("candidate"))):
    await db.resume_imports.delete_one({"id": import_id, "candidate_id": user["id"]})
    return {"ok": True}


@api_router.get("/auth/linkedin/config")
async def linkedin_config():
    enabled = bool(LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET and LINKEDIN_REDIRECT_URI)
    return {"enabled": enabled}


@api_router.get("/auth/linkedin/url")
async def linkedin_url(user: dict = Depends(require_role("candidate"))):
    if not (LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET and LINKEDIN_REDIRECT_URI):
        raise HTTPException(400, "Login com LinkedIn indisponível: configure LINKEDIN_CLIENT_ID/SECRET/REDIRECT_URI no backend.")
    from urllib.parse import urlencode
    params = {"response_type": "code", "client_id": LINKEDIN_CLIENT_ID,
              "redirect_uri": LINKEDIN_REDIRECT_URI, "scope": "openid profile email", "state": user["id"]}
    return {"url": "https://www.linkedin.com/oauth/v2/authorization?" + urlencode(params)}


@api_router.get("/auth/linkedin/callback")
async def linkedin_callback(code: str = "", state: str = ""):
    if not (LINKEDIN_CLIENT_ID and code and state):
        raise HTTPException(400, "Parâmetros inválidos ou LinkedIn não configurado.")
    try:
        tok = requests.post("https://www.linkedin.com/oauth/v2/accessToken", data={
            "grant_type": "authorization_code", "code": code, "redirect_uri": LINKEDIN_REDIRECT_URI,
            "client_id": LINKEDIN_CLIENT_ID, "client_secret": LINKEDIN_CLIENT_SECRET}, timeout=20).json()
        at = tok.get("access_token")
        info = requests.get("https://api.linkedin.com/v2/userinfo",
                            headers={"Authorization": f"Bearer {at}"}, timeout=20).json()
        await db.users.update_one({"_id": ObjectId(state)}, {"$set": {
            "linkedin_verified": True, "linkedin_id": info.get("sub")}})
    except Exception:
        logging.exception("linkedin oauth failed")
    front = FRONTEND_URL.rstrip("/")
    return RedirectResponse(f"{front}/app")


@api_router.get("/talent-pool")
async def talent_pool(user: dict = Depends(require_role("company", "admin"))):
    pool = await db.resumes.find({}, {"_id": 0}).to_list(200)
    return {"candidates": pool}


# ================= GAMES (candidate) =================
GAME_QUESTIONS = [
    {"id": "q1", "text": "Um prazo importante está apertado. O que fala mais alto em você?",
     "options": [{"label": "Organizo um plano e priorizo tarefas", "dim": "execucao"},
                 {"label": "Reúno o time para dividir o trabalho", "dim": "colaboracao"},
                 {"label": "Analiso os riscos antes de agir", "dim": "analitico"},
                 {"label": "Assumo a frente e distribuo funções", "dim": "lideranca"}]},
    {"id": "q2", "text": "Ao aprender algo novo, você prefere:",
     "options": [{"label": "Testar na prática rapidamente", "dim": "adaptabilidade"},
                 {"label": "Estudar a fundo antes", "dim": "analitico"},
                 {"label": "Aprender junto com colegas", "dim": "colaboracao"},
                 {"label": "Ensinar enquanto aprendo", "dim": "comunicacao"}]},
    {"id": "q3", "text": "Um colega discorda da sua ideia. Você:",
     "options": [{"label": "Ouço e busco um meio-termo", "dim": "colaboracao"},
                 {"label": "Apresento dados que sustentam minha ideia", "dim": "analitico"},
                 {"label": "Explico com clareza meu ponto de vista", "dim": "comunicacao"},
                 {"label": "Proponho testarmos as duas opções", "dim": "adaptabilidade"}]},
    {"id": "q4", "text": "O que te motiva mais no trabalho?",
     "options": [{"label": "Entregar resultados concretos", "dim": "execucao"},
                 {"label": "Resolver problemas complexos", "dim": "analitico"},
                 {"label": "Inspirar e guiar pessoas", "dim": "lideranca"},
                 {"label": "Construir relações e conexões", "dim": "comunicacao"}]},
    {"id": "q5", "text": "Diante de uma mudança inesperada, você:",
     "options": [{"label": "Adapto o plano rapidamente", "dim": "adaptabilidade"},
                 {"label": "Mantenho a equipe alinhada", "dim": "lideranca"},
                 {"label": "Reavalio os dados e ajusto", "dim": "analitico"},
                 {"label": "Foco em manter as entregas", "dim": "execucao"}]},
    {"id": "q6", "text": "Em um projeto em grupo, seu papel natural é:",
     "options": [{"label": "Coordenar e delegar", "dim": "lideranca"},
                 {"label": "Facilitar a comunicação", "dim": "comunicacao"},
                 {"label": "Executar com qualidade", "dim": "execucao"},
                 {"label": "Apoiar e integrar o time", "dim": "colaboracao"}]},
]
DIM_LABELS = {"execucao": "Execução", "colaboracao": "Colaboração", "analitico": "Analítico",
              "lideranca": "Liderança", "adaptabilidade": "Adaptabilidade", "comunicacao": "Comunicação"}


class GameAnswers(BaseModel):
    answers: List[dict]  # [{"id": "q1", "option": 0}]


@api_router.get("/games/questions")
async def game_questions(user: dict = Depends(require_role("candidate"))):
    qs = [{"id": q["id"], "text": q["text"], "options": [o["label"] for o in q["options"]]}
          for q in GAME_QUESTIONS]
    return {"questions": qs}


@api_router.post("/games/submit")
async def game_submit(data: GameAnswers, user: dict = Depends(require_role("candidate"))):
    qmap = {q["id"]: q for q in GAME_QUESTIONS}
    scores = {d: 0 for d in DIM_LABELS}
    for a in data.answers:
        q = qmap.get(a.get("id"))
        if not q:
            continue
        idx = a.get("option", 0)
        if 0 <= idx < len(q["options"]):
            scores[q["options"][idx]["dim"]] += 1
    total = sum(scores.values()) or 1
    traits = {DIM_LABELS[d]: round(v / total * 100) for d, v in scores.items()}
    top = sorted(traits.items(), key=lambda x: -x[1])[:3]
    resume = await db.resumes.find_one({"user_id": user["id"]}, {"_id": 0}) or {}
    try:
        ai = await ai_json(
            "Você é um orientador de carreira. Gere um perfil comportamental positivo e responsável, "
            "sem rótulos definitivos. Responda só JSON.",
            f"Traços (0-100): {json.dumps(traits, ensure_ascii=False)}. "
            f"Currículo resumido: {resume.get('headline','')} - habilidades: {', '.join(resume.get('skills',[]))}. "
            "Retorne {\"profile_label\": str (ex: 'Executor Colaborativo'), \"summary\": str (2 frases), "
            "\"suggested_skills\": [str] (até 6 competências para enriquecer o currículo), "
            "\"career_tips\": [str] (até 3 dicas)}.")
    except Exception as e:
        ai = {"profile_label": top[0][0] if top else "Perfil", "summary": "Perfil gerado a partir do jogo.",
              "suggested_skills": [], "career_tips": []}
    profile = {"traits": traits, "top": [t[0] for t in top], **ai,
               "completed_at": datetime.now(timezone.utc).isoformat()}
    merged_skills = list(dict.fromkeys((resume.get("skills", []) or []) + ai.get("suggested_skills", [])))
    await db.resumes.update_one({"user_id": user["id"]},
        {"$set": {"behavioral_profile": profile, "skills": merged_skills,
                  "games_completed": True, "candidate_name": user["name"],
                  "updated_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return {"message": "Perfil gerado e currículo enriquecido!", "profile": profile,
            "added_skills": ai.get("suggested_skills", [])}


# ================= JOBS =================
class JobInput(BaseModel):
    title: str
    description: str = ""
    requirements: List[str] = []
    desirables: List[str] = []
    location: str = ""
    work_mode: str = ""
    seniority: str = ""
    salary_type: str = "fixo"  # fixo | faixa
    salary_min: float = 0
    salary_max: Optional[float] = None
    show_salary_publicly: bool = True
    department_id: str = ""


JOB_LIMITS = {0: 1, 1: 3, 2: 15, 3: 100000}
FORBIDDEN_SALARY_TERMS = ["a combinar", "à combinar", "a negociar", "à negociar", "salario a combinar",
                          "salário a combinar", "combinar", "negociavel", "negociável"]


def _norm(s: str) -> str:
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", (s or "").lower()) if unicodedata.category(c) != "Mn")


def validate_job_salary(data: JobInput):
    if _norm(data.title + " " + data.description) and any(t in _norm(data.description) for t in FORBIDDEN_SALARY_TERMS):
        raise HTTPException(400, "A descrição não pode conter 'salário a combinar/negociar'. Informe um valor ou faixa.")
    if not data.salary_min or data.salary_min <= 0:
        raise HTTPException(400, "Informe um salário válido (maior que zero). 'A combinar' não é permitido.")
    if data.salary_type == "faixa":
        if not data.salary_max or data.salary_max < data.salary_min:
            raise HTTPException(400, "Na faixa salarial, o máximo deve ser maior ou igual ao mínimo.")
    else:
        data.salary_max = None


def salary_display(job: dict) -> str:
    if not job.get("show_salary_publicly", True):
        return "Salário não divulgado"
    mn, mx = job.get("salary_min"), job.get("salary_max")
    if job.get("salary_type") == "faixa" and mx:
        return f"R$ {mn:,.0f} a R$ {mx:,.0f}".replace(",", ".")
    return f"R$ {mn:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") if mn else ""


@api_router.post("/jobs")
async def create_job(data: JobInput, user: dict = Depends(require_role("company"))):
    level = company_plan_level(user)
    count = await db.jobs.count_documents({"company_id": user["id"], "status": "open"})
    if count >= JOB_LIMITS.get(level, 1):
        raise HTTPException(402, f"Limite de vagas do seu plano atingido ({JOB_LIMITS.get(level,1)}). "
                                 f"Faça upgrade para publicar mais vagas.")
    validate_job_salary(data)
    doc = data.model_dump()
    doc["salary_range"] = salary_display(doc)
    doc.update({"id": str(uuid.uuid4()), "company_id": user["id"], "company_name": user["name"],
                "status": "open", "created_at": datetime.now(timezone.utc).isoformat()})
    await db.jobs.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@api_router.get("/jobs")
async def list_jobs(user: dict = Depends(get_current_user)):
    q = {"company_id": user["id"]} if user["role"] == "company" else {"status": "open"}
    jobs = await db.jobs.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    if user["role"] == "candidate":
        applied = await db.applications.find({"candidate_id": user["id"]}, {"_id": 0, "job_id": 1, "status": 1}).to_list(500)
        status_by_job = {a["job_id"]: a.get("status", "recebida") for a in applied}
        for j in jobs:
            j["applied"] = j["id"] in status_by_job
            j["application_status"] = status_by_job.get(j["id"])
    return {"jobs": jobs}


@api_router.get("/jobs/{job_id}")
async def get_job(job_id: str, user: dict = Depends(get_current_user)):
    job = await db.jobs.find_one({"id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(404, "Vaga não encontrada")
    return job


class ApplyInput(BaseModel):
    cover: str = ""


@api_router.post("/jobs/{job_id}/apply")
async def apply_job(job_id: str, data: ApplyInput, user: dict = Depends(require_role("candidate"))):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(404, "Vaga não encontrada")
    resume = await db.resumes.find_one({"user_id": user["id"]}, {"_id": 0})
    if not resume:
        raise HTTPException(400, "Complete seu currículo antes de se candidatar")
    existing = await db.applications.find_one({"job_id": job_id, "candidate_id": user["id"]})
    if existing:
        raise HTTPException(400, "Você já se candidatou a esta vaga")
    doc = {"id": str(uuid.uuid4()), "job_id": job_id, "company_id": job["company_id"],
           "candidate_id": user["id"], "candidate_name": user["name"], "cover": data.cover,
           "status": "recebida", "ai_score": None, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.applications.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Candidatura enviada", "application": doc}


@api_router.get("/jobs/{job_id}/applicants")
async def job_applicants(job_id: str, user: dict = Depends(require_role("company"))):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job["company_id"] != user["id"]:
        raise HTTPException(404, "Vaga não encontrada")
    apps = await db.applications.find({"job_id": job_id}, {"_id": 0}).to_list(500)
    return {"applicants": apps}


class ApplicationDecision(BaseModel):
    decision: str  # aprovado | reprovado | entrevista


_APP_DECISION_MSG = {
    "aprovado": ("🎉 Você foi aprovado(a)!",
                 "Parabéns! Você avançou no processo seletivo da vaga \"{job}\" na {company}. Em breve entraremos em contato."),
    "entrevista": ("Você foi convidado(a) para entrevista",
                   "A {company} quer conversar com você sobre a vaga \"{job}\". Fique atento(a) ao seu contato."),
    "reprovado": ("Atualização sobre sua candidatura",
                  "Agradecemos seu interesse na vaga \"{job}\" na {company}. Desta vez seguimos com outros perfis, mas seu currículo fica no nosso banco de talentos."),
}


@api_router.post("/applications/{application_id}/decision")
async def decide_application(application_id: str, data: ApplicationDecision,
                            user: dict = Depends(require_role("company"))):
    if data.decision not in _APP_DECISION_MSG:
        raise HTTPException(400, "Decisão inválida")
    app = await db.applications.find_one({"id": application_id, "company_id": user["id"]})
    if not app:
        raise HTTPException(404, "Candidatura não encontrada")
    job = await db.jobs.find_one({"id": app["job_id"]}, {"title": 1})
    job_title = (job or {}).get("title", "a vaga")
    status_map = {"aprovado": "aprovado", "entrevista": "entrevista", "reprovado": "reprovado"}
    await db.applications.update_one({"id": application_id},
        {"$set": {"status": status_map[data.decision],
                  "decided_at": datetime.now(timezone.utc).isoformat()}})
    title, body_tpl = _APP_DECISION_MSG[data.decision]
    await notify_user(app["candidate_id"], "selecao", title,
                      body_tpl.format(job=job_title, company=user.get("name", "empresa")),
                      "/app", {"application_id": application_id, "job_id": app["job_id"]},
                      category="selecao")
    return {"message": f"Candidato notificado: {data.decision}", "status": status_map[data.decision]}


# ---- AI adherence: suggest candidates from talent pool ----
@api_router.post("/jobs/{job_id}/ai-suggest")
async def ai_suggest(job_id: str, user: dict = Depends(require_role("company", "admin"))):
    if user["role"] == "company" and company_plan_level(user) < 1:
        raise HTTPException(402, "A análise por IA exige um plano ativo. Assine um plano para desbloquear.")
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(404, "Vaga não encontrada")
    resumes = await db.resumes.find({}, {"_id": 0}).to_list(30)
    if not resumes:
        return {"suggestions": [], "message": "Ainda não há currículos no banco de talentos."}
    users_map = {}
    for r in resumes:
        u = await db.users.find_one({"_id": ObjectId(r["user_id"])})
        if u:
            users_map[r["user_id"]] = serialize_user(u)
    candidates_text = "\n\n".join(
        f"[CANDIDATO_ID: {r['user_id']}]\n{resume_to_text(users_map.get(r['user_id'], {'name': r.get('candidate_name','')}), r)}"
        for r in resumes if r["user_id"] in users_map or r.get("candidate_name"))
    system = ("Você é um especialista em recrutamento e seleção. Avalie a aderência de candidatos a uma vaga "
              "de forma objetiva, explicável e SEM usar atributos protegidos (raça, gênero, idade, religião, etc.). "
              "Responda SOMENTE com JSON válido.")
    prompt = (f"VAGA:\n{job_to_text(job)}\n\nCANDIDATOS:\n{candidates_text}\n\n"
              "Retorne um JSON com a chave 'suggestions' contendo uma lista ordenada do maior para o menor "
              "'adherence' (0-100). Cada item: {\"candidate_id\": str, \"name\": str, \"adherence\": int, "
              "\"summary\": str (1 frase), \"matched\": [str], \"missing\": [str], \"strengths\": [str], "
              "\"attention\": [str], \"interview_questions\": [str]}. Máximo de 3 itens em cada lista interna.")
    suggestions: list = []
    try:
        data = await ai_json(system, prompt)
        suggestions = data.get("suggestions", data if isinstance(data, list) else [])
    except Exception as e:
        logging.exception("ai-suggest failed")
        raise HTTPException(500, f"Falha na análise por IA: {e}")
    # persist scores on applications if candidate applied
    for s in suggestions:
        await db.applications.update_one(
            {"job_id": job_id, "candidate_id": s.get("candidate_id")},
            {"$set": {"ai_score": s.get("adherence"), "ai_summary": s.get("summary")}})
    return {"suggestions": suggestions}


# ================= EMPLOYEES (company adds) =================
class EmployeeInput(BaseModel):
    name: str
    email: EmailStr
    position: str = ""
    password: str = Field(default="", min_length=0)
    birthday: str = ""
    department_id: str = ""
    contract_type: str = "CLT"  # CLT | PJ | Estagio | Temporario
    experience_end_date: str = ""  # YYYY-MM-DD


@api_router.post("/company/employees")
async def add_employee(data: EmployeeInput, user: dict = Depends(require_role("company"))):
    if company_plan_level(user) < 2:
        raise HTTPException(402, "A gestão de funcionários (ponto, holerite, atestado) exige o plano "
                                 "Intermediário ou superior.")
    email = data.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "E-mail já cadastrado")
    pwd = data.password or secrets.token_urlsafe(6)
    dept_name = ""
    if data.department_id:
        d = await db.departments.find_one({"id": data.department_id, "company_id": user["id"]})
        dept_name = d["name"] if d else ""
    doc = {"email": email, "password_hash": hash_password(pwd), "name": data.name,
           "role": "employee", "company_id": user["id"], "company_name": user["name"],
           "position": data.position, "birthday": data.birthday, "auth_provider": "password",
           "department_id": data.department_id, "department_name": dept_name,
           "contract_type": data.contract_type, "experience_end_date": data.experience_end_date,
           "status": "ativo", "hired_at": datetime.now(timezone.utc).isoformat(),
           "created_at": datetime.now(timezone.utc)}
    await db.users.insert_one(doc)
    return {"message": "Funcionário adicionado", "email": email, "temp_password": pwd}


@api_router.get("/company/employees")
async def list_employees(user: dict = Depends(require_role("company"))):
    emps = await db.users.find({"role": "employee", "company_id": user["id"]}).to_list(500)
    out = []
    for e in emps:
        out.append({"id": str(e["_id"]), "name": e.get("name"), "email": e.get("email"),
                    "position": e.get("position", ""), "birthday": e.get("birthday", ""),
                    "department_id": e.get("department_id", ""), "department_name": e.get("department_name", ""),
                    "contract_type": e.get("contract_type", "CLT"), "status": e.get("status", "ativo"),
                    "experience_end_date": e.get("experience_end_date", "")})
    return {"employees": out}


# ================= PONTO (employee) =================
class FaceEnrollInput(BaseModel):
    image_base64: str


class PontoInput(BaseModel):
    type: str  # entrada | saida | intervalo
    lat: Optional[float] = None
    lng: Optional[float] = None
    address: str = ""
    selfie_base64: str = ""


@api_router.get("/ponto/face-status")
async def face_status(user: dict = Depends(require_role("employee"))):
    u = await db.users.find_one({"_id": ObjectId(user["id"])})
    return {"enrolled": bool(u.get("face_ref_path"))}


@api_router.post("/ponto/enroll-face")
async def enroll_face(data: FaceEnrollInput, user: dict = Depends(require_role("employee"))):
    # Validate a real face is present (with liveness) before enrolling
    check: dict = {}
    try:
        check = await ai_vision_json(
            "Você valida fotos de rosto para cadastro biométrico de ponto. Responda só JSON.",
            "A imagem contém um rosto humano nítido, único e é uma pessoa real (não foto de tela/papel)? "
            "Retorne {\"face\": bool, \"live\": bool, \"reason\": str}.",
            [data.image_base64])
    except Exception as e:
        raise HTTPException(500, f"Falha ao validar rosto: {e}")
    if not check.get("face"):
        raise HTTPException(400, f"Rosto não detectado: {check.get('reason','')}")
    path = save_image_b64(user["id"], data.image_base64, "faces")
    await db.users.update_one({"_id": ObjectId(user["id"])}, {"$set": {"face_ref_path": path}})
    return {"message": "Rosto cadastrado com sucesso", "live": check.get("live", True)}


@api_router.post("/ponto")
async def register_ponto(data: PontoInput, user: dict = Depends(require_role("employee"))):
    u = await db.users.find_one({"_id": ObjectId(user["id"])})
    face_check = None
    if u.get("face_ref_path"):
        if not data.selfie_base64:
            raise HTTPException(400, "Selfie obrigatória para o reconhecimento facial do ponto.")
        try:
            ref_bytes, _ = get_object(u["face_ref_path"])
            ref_b64 = base64.b64encode(ref_bytes).decode()
            face_check = await ai_vision_json(
                "Você é um sistema de reconhecimento facial para registro de ponto. "
                "A IMAGEM 1 é o rosto cadastrado (referência) e a IMAGEM 2 é a selfie do momento. Responda só JSON.",
                "Compare as duas imagens. Retorne {\"same_person\": bool, \"confidence\": int (0-100), "
                "\"live\": bool (a IMAGEM 2 é uma pessoa real, não foto de tela/papel), \"reason\": str}.",
                [ref_b64, data.selfie_base64])
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(500, f"Falha na verificação facial: {e}")
        if not face_check.get("same_person"):
            raise HTTPException(400, "Verificação facial falhou: " + face_check.get("reason", "o rosto não confere com o cadastro"))
    selfie_path = save_image_b64(user["id"], data.selfie_base64, "ponto_selfies") if data.selfie_base64 else None
    doc = {"id": str(uuid.uuid4()), "employee_id": user["id"], "employee_name": user["name"],
           "company_id": user.get("company_id"), "type": data.type,
           "lat": data.lat, "lng": data.lng, "address": data.address,
           "selfie_path": selfie_path, "face_verified": bool(face_check and face_check.get("same_person")),
           "face_confidence": face_check.get("confidence") if face_check else None,
           "liveness_ok": face_check.get("live") if face_check else None,
           "timestamp": datetime.now(timezone.utc).isoformat()}
    await db.ponto_records.insert_one(dict(doc))
    doc.pop("_id", None)
    _labels = {"entrada": "Entrada", "intervalo": "Intervalo", "saida": "Saída"}
    _hora = datetime.now(ZoneInfo("America/Sao_Paulo")).strftime("%H:%M")
    await notify_user(user["id"], "ponto", "Ponto registrado",
                      f"{_labels.get(data.type, 'Ponto')} registrada às {_hora}.", "/app",
                      category="ponto")
    return {"message": "Ponto registrado", "record": doc, "face_check": face_check}


@api_router.get("/ponto/me")
async def my_ponto(user: dict = Depends(require_role("employee"))):
    recs = await db.ponto_records.find({"employee_id": user["id"]}, {"_id": 0}).sort("timestamp", -1).to_list(200)
    return {"records": recs}


# ================= DEPARTAMENTOS / DP / TURNOVER =================
class DepartmentInput(BaseModel):
    name: str
    vacancy_budget: int = 0


class TerminateInput(BaseModel):
    reason: str = ""


@api_router.post("/departments")
async def create_department(data: DepartmentInput, user: dict = Depends(require_role("company"))):
    doc = {"id": str(uuid.uuid4()), "company_id": user["id"], "name": data.name,
           "vacancy_budget": int(data.vacancy_budget), "created_at": datetime.now(timezone.utc).isoformat()}
    await db.departments.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Setor criado", "department": doc}


@api_router.get("/departments")
async def list_departments(user: dict = Depends(require_role("company", "admin"))):
    deps = await db.departments.find({"company_id": user["id"]}, {"_id": 0}).to_list(200)
    return {"departments": deps}


@api_router.post("/company/employees/{emp_id}/terminate")
async def terminate_employee(emp_id: str, data: TerminateInput, user: dict = Depends(require_role("company"))):
    emp = await db.users.find_one({"_id": ObjectId(emp_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    now = datetime.now(timezone.utc).isoformat()
    await db.users.update_one({"_id": ObjectId(emp_id)}, {"$set": {"status": "desligado", "terminated_at": now}})
    await db.terminations.insert_one({"id": str(uuid.uuid4()), "company_id": user["id"], "employee_id": emp_id,
        "employee_name": emp.get("name"), "department_id": emp.get("department_id", ""),
        "department_name": emp.get("department_name", ""), "reason": data.reason, "created_at": now})
    return {"message": "Funcionário desligado"}


@api_router.get("/company/experience-alerts")
async def experience_alerts(user: dict = Depends(require_role("company"))):
    today = datetime.now(timezone.utc).date()
    alerts = []
    async for e in db.users.find({"role": "employee", "company_id": user["id"], "status": "ativo",
                                  "experience_end_date": {"$nin": ["", None]}}):
        try:
            end = datetime.fromisoformat(e["experience_end_date"]).date()
        except Exception:
            continue
        days = (end - today).days
        if days <= 15:
            alerts.append({"employee_id": str(e["_id"]), "name": e.get("name"),
                           "department_name": e.get("department_name", ""), "contract_type": e.get("contract_type", ""),
                           "experience_end_date": e["experience_end_date"], "days_left": days})
    alerts.sort(key=lambda x: x["days_left"])
    return {"alerts": alerts}


@api_router.get("/company/birthdays")
async def birthdays(user: dict = Depends(require_role("company"))):
    now = datetime.now(timezone.utc)
    month, day = now.month, now.day
    today_list, month_list = [], []
    async for e in db.users.find({"role": "employee", "company_id": user["id"], "status": "ativo",
                                  "birthday": {"$nin": ["", None]}}):
        b = str(e.get("birthday", ""))
        bm = bd = None
        try:
            if "-" in b:  # YYYY-MM-DD
                parts = b.split("-")
                bm, bd = int(parts[1]), int(parts[2])
            elif "/" in b:  # DD/MM
                parts = b.split("/")
                bd, bm = int(parts[0]), int(parts[1])
        except Exception:
            continue
        if bm != month:
            continue
        item = {"name": e.get("name"), "department_name": e.get("department_name", ""), "day": bd}
        month_list.append(item)
        if bd == day:
            today_list.append(item)
    month_list.sort(key=lambda x: x["day"])
    return {"today": today_list, "month": month_list}


@api_router.get("/company/vacation-alerts")
async def vacation_alerts(user: dict = Depends(require_role("company"))):
    now = datetime.now(timezone.utc)
    alerts = []
    async for e in db.users.find({"role": "employee", "company_id": user["id"], "status": "ativo",
                                  "hired_at": {"$nin": ["", None]}}):
        try:
            hired = datetime.fromisoformat(e["hired_at"])
        except Exception:
            continue
        # Prazo legal para conceder férias: fim do período concessivo ~ admissão + 24 meses
        deadline = hired + timedelta(days=730)
        days_left = (deadline.date() - now.date()).days
        if days_left <= 90:  # aproximando do vencimento (ou vencido)
            recent = await db.vacations.find_one({"employee_id": str(e["_id"]), "status": "aprovado",
                "created_at": {"$gte": (now - timedelta(days=365)).isoformat()}})
            if recent:
                continue  # já tirou férias no período -> sem alerta
            alerts.append({"name": e.get("name"), "department_name": e.get("department_name", ""),
                           "deadline": deadline.date().isoformat(), "days_left": days_left})
    alerts.sort(key=lambda x: x["days_left"])
    return {"alerts": alerts}


def _finalize_department_rows(per: dict) -> list:
    rows = []
    for r in per.values():
        headcount = r["active_employees"] + r["terminations"]
        r["turnover_rate"] = round((r["terminations"] / headcount) * 100, 1) if headcount else 0.0
        r["budget_used"] = r["open_jobs"] + r["active_employees"]
        r["budget_pct"] = round((r["budget_used"] / r["budget"]) * 100) if r["budget"] else 0
        if r["name"] != "Sem setor" or r["hires"] or r["open_jobs"] or r["terminations"]:
            rows.append(r)
    return rows


def _analytics_summary(rows: list) -> dict:
    hires_rows = [r for r in rows if r["name"] != "Sem setor"]
    top_hiring = max(hires_rows, key=lambda x: x["hires"], default=None)
    top_firing = max(hires_rows, key=lambda x: x["terminations"], default=None)
    total_active = sum(r["active_employees"] for r in rows)
    total_term = sum(r["terminations"] for r in rows)
    total_head = total_active + total_term
    return {"departments": rows,
            "totals": {"active_employees": total_active, "terminations": total_term,
                       "open_jobs": sum(r["open_jobs"] for r in rows),
                       "turnover_rate": round((total_term / total_head) * 100, 1) if total_head else 0.0},
            "top_hiring": top_hiring, "top_firing": top_firing}


@api_router.get("/company/analytics")
async def company_analytics(user: dict = Depends(require_role("company", "admin")),
                            department_id: Optional[str] = None, period_days: Optional[int] = None):
    cid = user["id"]
    cutoff = None
    if period_days and period_days > 0:
        cutoff = (datetime.now(timezone.utc) - timedelta(days=period_days)).isoformat()
    dept_q = {"company_id": cid}
    if department_id:
        dept_q["id"] = department_id
    deps = await db.departments.find(dept_q, {"_id": 0}).to_list(200)
    per = {}
    for d in deps:
        per[d["id"]] = {"department_id": d["id"], "name": d["name"], "budget": d.get("vacancy_budget", 0),
                        "open_jobs": 0, "active_employees": 0, "hires": 0, "terminations": 0}
    if not department_id:
        per["_none"] = {"department_id": "", "name": "Sem setor", "budget": 0,
                        "open_jobs": 0, "active_employees": 0, "hires": 0, "terminations": 0}

    def bucket_for(dep_id):
        key = dep_id or "_none"
        if department_id:
            return per.get(dep_id) if dep_id == department_id else None
        return per.get(key, per.get("_none"))

    async for j in db.jobs.find({"company_id": cid, "status": "open"}):
        if cutoff and j.get("created_at", "") < cutoff:
            continue
        b = bucket_for(j.get("department_id") or "")
        if b: b["open_jobs"] += 1
    async for e in db.users.find({"role": "employee", "company_id": cid}):
        b = bucket_for(e.get("department_id") or "")
        if not b:
            continue
        if e.get("status", "ativo") == "ativo":
            b["active_employees"] += 1
        if not cutoff or e.get("hired_at", "") >= cutoff:
            b["hires"] += 1
    async for t in db.terminations.find({"company_id": cid}):
        if cutoff and t.get("created_at", "") < cutoff:
            continue
        b = bucket_for(t.get("department_id") or "")
        if b: b["terminations"] += 1

    rows = _finalize_department_rows(per)
    return _analytics_summary(rows)


# ================= FÉRIAS =================
class VacationRequest(BaseModel):
    start_date: str
    end_date: str
    days: int = 0


@api_router.post("/vacation/request")
async def request_vacation(data: VacationRequest, user: dict = Depends(require_role("employee"))):
    doc = {"id": str(uuid.uuid4()), "employee_id": user["id"], "employee_name": user["name"],
           "company_id": user.get("company_id"), "start_date": data.start_date, "end_date": data.end_date,
           "days": data.days, "status": "pendente", "created_at": datetime.now(timezone.utc).isoformat()}
    await db.vacations.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Solicitação de férias enviada", "vacation": doc}


@api_router.get("/vacation/me")
async def my_vacations(user: dict = Depends(require_role("employee"))):
    recs = await db.vacations.find({"employee_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"vacations": recs}


@api_router.get("/company/vacations")
async def company_vacations(user: dict = Depends(require_role("company"))):
    recs = await db.vacations.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(300)
    return {"vacations": recs}


class VacationDecision(BaseModel):
    decision: str  # aprovado | rejeitado


@api_router.post("/company/vacation/{vac_id}/decision")
async def decide_vacation(vac_id: str, data: VacationDecision, user: dict = Depends(require_role("company"))):
    vac = await db.vacations.find_one({"id": vac_id, "company_id": user["id"]})
    if not vac:
        raise HTTPException(404, "Solicitação não encontrada")
    status = "aprovado" if data.decision == "aprovado" else "rejeitado"
    await db.vacations.update_one({"id": vac_id}, {"$set": {"status": status,
        "decided_at": datetime.now(timezone.utc).isoformat()}})
    return {"message": f"Férias {status}", "status": status}


# ================= AVALIAÇÃO 360 =================
class EvalCycleInput(BaseModel):
    employee_id: str
    title: str = "Avaliação 360"
    competencies: List[str]
    evaluator_ids: List[str] = []
    include_self: bool = True


@api_router.post("/evaluations")
async def create_evaluation_cycle(data: EvalCycleInput, user: dict = Depends(require_role("company"))):
    evaluated = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not evaluated:
        raise HTTPException(404, "Funcionário avaliado não encontrado")
    participants = []
    for eid in data.evaluator_ids:
        ev = await db.users.find_one({"_id": ObjectId(eid), "company_id": user["id"]})
        if ev:
            rel = "auto" if eid == data.employee_id else "par"
            participants.append({"evaluator_id": eid, "evaluator_name": ev.get("name"),
                                 "relation": rel, "status": "pendente", "scores": {}, "comment": ""})
    if data.include_self and not any(p["evaluator_id"] == data.employee_id for p in participants):
        participants.append({"evaluator_id": data.employee_id, "evaluator_name": evaluated.get("name"),
                             "relation": "auto", "status": "pendente", "scores": {}, "comment": ""})
    doc = {"id": str(uuid.uuid4()), "company_id": user["id"], "employee_id": data.employee_id,
           "employee_name": evaluated.get("name"), "title": data.title, "competencies": data.competencies,
           "participants": participants, "status": "aberto", "created_at": datetime.now(timezone.utc).isoformat()}
    await db.evaluations.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Ciclo de avaliação criado", "evaluation": doc}


def eval_aggregate(cycle: dict) -> dict:
    comps = cycle.get("competencies", [])
    done = [p for p in cycle.get("participants", []) if p.get("status") == "concluido"]
    averages = {}
    for c in comps:
        vals = [p["scores"].get(c) for p in done if isinstance(p.get("scores", {}).get(c), (int, float))]
        averages[c] = round(sum(vals) / len(vals), 2) if vals else None
    comments = [{"by": p["evaluator_name"], "relation": p["relation"], "comment": p["comment"]}
                for p in done if p.get("comment")]
    return {"averages": averages, "comments": comments,
            "progress": f"{len(done)}/{len(cycle.get('participants', []))}"}


@api_router.get("/evaluations/company")
async def evals_company(user: dict = Depends(require_role("company"))):
    cycles = await db.evaluations.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    for c in cycles:
        c["result"] = eval_aggregate(c)
    return {"evaluations": cycles}


@api_router.get("/evaluations/me")
async def evals_me(user: dict = Depends(require_role("employee"))):
    cycles = await db.evaluations.find({"participants.evaluator_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    out = []
    for c in cycles:
        mine = next((p for p in c["participants"] if p["evaluator_id"] == user["id"]), None)
        out.append({"id": c["id"], "title": c["title"], "employee_name": c["employee_name"],
                    "competencies": c["competencies"], "relation": mine["relation"] if mine else "par",
                    "status": mine["status"] if mine else "pendente"})
    return {"evaluations": out}


class EvalSubmit(BaseModel):
    scores: dict
    comment: str = ""


@api_router.post("/evaluations/{cid}/submit")
async def submit_evaluation(cid: str, data: EvalSubmit, user: dict = Depends(require_role("employee"))):
    cycle = await db.evaluations.find_one({"id": cid})
    if not cycle or not any(p["evaluator_id"] == user["id"] for p in cycle["participants"]):
        raise HTTPException(404, "Avaliação não encontrada para você")
    scores = {k: float(v) for k, v in data.scores.items() if str(v) != ""}
    await db.evaluations.update_one({"id": cid, "participants.evaluator_id": user["id"]},
        {"$set": {"participants.$.scores": scores, "participants.$.comment": data.comment,
                  "participants.$.status": "concluido"}})
    return {"message": "Avaliação enviada"}


# ================= TRILHA DE CARREIRA =================
class CareerStep(BaseModel):
    title: str
    competencies: List[str] = []
    description: str = ""


class CareerTrackInput(BaseModel):
    role: str
    steps: List[CareerStep]


@api_router.post("/career-tracks")
async def create_track(data: CareerTrackInput, user: dict = Depends(require_role("company"))):
    doc = {"id": str(uuid.uuid4()), "company_id": user["id"], "role": data.role,
           "steps": [s.model_dump() for s in data.steps], "created_at": datetime.now(timezone.utc).isoformat()}
    await db.career_tracks.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Trilha criada", "track": doc}


@api_router.get("/career-tracks")
async def list_tracks(user: dict = Depends(get_current_user)):
    cid = company_id_of(user)
    if not cid:
        return {"tracks": [], "my_role": None}
    tracks = await db.career_tracks.find({"company_id": cid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    my_role = None
    if user["role"] == "employee":
        u = await db.users.find_one({"_id": ObjectId(user["id"])})
        my_role = (u or {}).get("position", "")
    return {"tracks": tracks, "my_role": my_role}


# ================= EXPORT CSV =================
@api_router.get("/company/analytics/export")
async def export_analytics(user: dict = Depends(require_role("company")),
                           department_id: Optional[str] = None, period_days: Optional[int] = None):
    data = await company_analytics(user, department_id, period_days)
    lines = ["Setor;Budget;Budget Usado;Vagas Abertas;Colaboradores Ativos;Contratacoes;Desligamentos;Turnover(%)"]
    for r in data["departments"]:
        lines.append(f"{r['name']};{r['budget']};{r['budget_used']};{r['open_jobs']};"
                     f"{r['active_employees']};{r['hires']};{r['terminations']};{r['turnover_rate']}")
    t = data["totals"]
    lines.append(f"TOTAL;;;{t['open_jobs']};{t['active_employees']};;{t['terminations']};{t['turnover_rate']}")
    csv = "\ufeff" + "\n".join(lines)
    return Response(content=csv, media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=nexo_dp_relatorio.csv"})


# ================= HOLERITE + FOLHA =================
def calc_inss(gross: float) -> float:
    brackets = [(1518.00, 0.075), (2793.88, 0.09), (4190.83, 0.12), (8157.41, 0.14)]
    inss, prev = 0.0, 0.0
    for cap, rate in brackets:
        if gross > prev:
            inss += (min(gross, cap) - prev) * rate
            prev = cap
        else:
            break
    return round(min(inss, 1264.49), 2)  # teto INSS 2025


def calc_irrf(base: float) -> float:
    table = [(2259.20, 0, 0), (2826.65, 0.075, 169.44), (3751.05, 0.15, 381.44),
             (4664.68, 0.225, 662.77), (float("inf"), 0.275, 896.00)]
    for cap, rate, deduz in table:
        if base <= cap:
            return round(max(base * rate - deduz, 0), 2)
    return 0.0


def compute_payroll(gross: float, vt_benefit: float, other_deductions: float, extra_deductions=None):
    extra_deductions = extra_deductions or []
    inss = calc_inss(gross)
    irrf = calc_irrf(gross - inss)
    vt_desc = round(min(gross * 0.06, vt_benefit), 2) if vt_benefit else 0.0
    extra_total = round(sum(float(d.get("value", 0) or 0) for d in extra_deductions), 2)
    net = round(gross - inss - irrf - vt_desc - other_deductions - extra_total, 2)
    items = [
        {"label": "Salário base", "type": "provento", "value": round(gross, 2)},
        {"label": "INSS", "type": "desconto", "value": inss},
        {"label": "IRRF", "type": "desconto", "value": irrf},
    ]
    if vt_desc:
        items.append({"label": "Vale-transporte (6%)", "type": "desconto", "value": vt_desc})
    for d in extra_deductions:
        if float(d.get("value", 0) or 0) > 0:
            items.append({"label": d["label"], "type": "desconto", "value": round(float(d["value"]), 2)})
    if other_deductions:
        items.append({"label": "Outros descontos", "type": "desconto", "value": round(other_deductions, 2)})
    return {"gross": round(gross, 2), "inss": inss, "irrf": irrf, "vt_discount": vt_desc,
            "extra_deductions": extra_total, "other_deductions": round(other_deductions, 2),
            "net": net, "items": items}


def _atestado_days(at: dict) -> int:
    """Nº de dias de um atestado (IA -> datas -> 1)."""
    ai = at.get("ai_analysis") or {}
    try:
        d = int(ai.get("days") or 0)
        if d > 0:
            return d
    except (TypeError, ValueError):
        pass
    sd, ed = at.get("start_date", ""), at.get("end_date", "")
    try:
        if sd and ed:
            s = datetime.fromisoformat(sd)
            e = datetime.fromisoformat(ed)
            return max((e - s).days + 1, 1)
    except ValueError:
        pass
    return 1


class HoleriteInput(BaseModel):
    employee_id: str
    reference: str
    gross: float
    other_deductions: float = 0


async def _holerite_benefit_deductions(employee_id: str, company_id: str):
    """VT (6% base) + coparticipação do funcionário nos demais cartões."""
    vt_benefit = 0.0
    copart_total = 0.0
    async for card in db.benefit_cards.find({"employee_id": employee_id, "company_id": company_id}):
        cats = card.get("categories", {}) or {}
        vt_benefit += float(cats.get("VT", 0) or 0)
        pct = float(card.get("coparticipation_pct", 0) or 0)
        if pct > 0:
            base = sum(float(v or 0) for k, v in cats.items() if k != "VT")
            copart_total += base * pct / 100.0
    return vt_benefit, round(copart_total, 2)


async def _holerite_absences(employee_id: str, company_id: str, gross: float):
    """Faltas não abonadas (atestados rejeitados ainda não descontados em folha)."""
    absence_days = 0
    absence_ids = []
    async for at in db.atestados.find({"employee_id": employee_id, "company_id": company_id,
                                       "status": "rejeitado", "payroll_deducted": {"$ne": True}}):
        absence_days += _atestado_days(at)
        absence_ids.append(at["id"])
    absence_value = round(gross / 30 * absence_days, 2) if absence_days else 0.0
    return absence_days, absence_value, absence_ids


@api_router.post("/company/holerite")
async def create_holerite(data: HoleriteInput, user: dict = Depends(require_role("company"))):
    emp = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    vt_benefit, copart_total = await _holerite_benefit_deductions(data.employee_id, user["id"])
    absence_days, absence_value, absence_ids = await _holerite_absences(data.employee_id, user["id"], data.gross)
    extra = []
    if copart_total > 0:
        extra.append({"label": "Coparticipação em benefícios", "value": copart_total})
    if absence_value > 0:
        extra.append({"label": f"Faltas não abonadas ({absence_days}d)", "value": absence_value})
    payroll = compute_payroll(data.gross, vt_benefit, data.other_deductions, extra)
    doc = {"id": str(uuid.uuid4()), "employee_id": data.employee_id, "company_id": user["id"],
           "reference": data.reference, "type": "mensal", "gross": payroll["gross"],
           "deductions": round(payroll["inss"] + payroll["irrf"] + payroll["vt_discount"]
                               + payroll["extra_deductions"] + payroll["other_deductions"], 2),
           "net": payroll["net"], "inss": payroll["inss"], "irrf": payroll["irrf"],
           "vt_discount": payroll["vt_discount"], "coparticipation": copart_total,
           "absence_days": absence_days, "absence_value": absence_value, "items": payroll["items"],
           "status": "rascunho", "email_status": "nao_enviado",
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.holerites.insert_one(dict(doc))
    doc.pop("_id", None)
    if absence_ids:
        await db.atestados.update_many({"id": {"$in": absence_ids}},
                                       {"$set": {"payroll_deducted": True}})
    return {"message": "Holerite gerado com cálculo automático (INSS, IRRF, VT, benefícios e faltas)",
            "holerite": doc}


@api_router.get("/holerite/me")
async def my_holerites(user: dict = Depends(require_role("employee"))):
    recs = await db.holerites.find({"employee_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"holerites": recs}


def _fmt_brl(v) -> str:
    try:
        s = f"{float(v):,.2f}"
    except (TypeError, ValueError):
        return "R$ 0,00"
    s = s.replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {s}"


_PDF_NAVY = colors.HexColor("#173B67")
_PDF_GREEN = colors.HexColor("#20B486")
_PDF_GREY = colors.HexColor("#64748b")
_PDF_RED = colors.HexColor("#dc2626")


def _recibo_header(c, W, H, left, right, titulo):
    c.setFillColor(_PDF_NAVY)
    c.rect(0, H - 32 * mm, W, 32 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 18)
    c.drawString(left, H - 18 * mm, "Nexo Pessoas")
    c.setFont("Helvetica", 11)
    c.drawString(left, H - 25 * mm, titulo)
    c.setFont("Helvetica", 9)
    c.drawRightString(right, H - 25 * mm, f"Emitido em {datetime.now(timezone.utc).strftime('%d/%m/%Y')}")


def _recibo_parties(c, H, left, company_name, employee, holerite):
    y = H - 45 * mm
    c.setFillColor(colors.black)
    for label, value in (
        ("Empresa:", str(company_name or "-")),
        ("Funcionário:", f"{employee.get('name', '-')}  ({employee.get('email', '')})"),
        ("Referência:", str(holerite.get("reference", "-"))),
    ):
        c.setFont("Helvetica-Bold", 10)
        c.drawString(left, y, label)
        c.setFont("Helvetica", 10)
        c.drawString(left + 25 * mm, y, value)
        y -= 6 * mm
    return y


def _recibo_items(c, W, H, left, right, y):
    y -= 6 * mm  # spacing after party block
    c.setFillColor(_PDF_NAVY)
    c.rect(left, y - 2 * mm, right - left, 8 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(left + 3 * mm, y, "Descrição")
    c.drawString(left + 105 * mm, y, "Tipo")
    c.drawRightString(right - 3 * mm, y, "Valor")
    return y - 8 * mm


def _recibo_item_rows(c, W, H, left, right, y, items):
    c.setFont("Helvetica", 9)
    for it in items:
        if it.get("type") == "info":
            continue
        c.setFillColor(colors.black)
        c.drawString(left + 3 * mm, y, str(it.get("label", "")))
        tipo = it.get("type", "")
        c.setFillColor(_PDF_GREEN if tipo == "provento" else _PDF_RED)
        c.drawString(left + 105 * mm, y, "Provento" if tipo == "provento" else "Desconto")
        c.setFillColor(colors.black)
        c.drawRightString(right - 3 * mm, y, _fmt_brl(it.get("value", 0)))
        y -= 6 * mm
        if y < 45 * mm:
            c.showPage()
            y = H - 30 * mm
    return y


def _recibo_totals(c, left, right, y, holerite):
    y -= 4 * mm
    c.setStrokeColor(_PDF_GREY)
    c.line(left, y, right, y)
    y -= 8 * mm
    c.setFont("Helvetica", 10)
    c.drawString(left + 3 * mm, y, "Total de proventos (bruto)")
    c.drawRightString(right - 3 * mm, y, _fmt_brl(holerite.get("gross", 0)))
    y -= 6 * mm
    c.drawString(left + 3 * mm, y, "Total de descontos")
    c.drawRightString(right - 3 * mm, y, _fmt_brl(holerite.get("deductions", 0)))
    y -= 9 * mm
    c.setFillColor(_PDF_GREEN)
    c.rect(left, y - 2 * mm, right - left, 9 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(left + 3 * mm, y, "LÍQUIDO A RECEBER")
    c.drawRightString(right - 3 * mm, y, _fmt_brl(holerite.get("net", 0)))


def build_recibo_pdf(company_name: str, employee: dict, holerite: dict) -> bytes:
    buf = io.BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=A4)
    W, H = A4
    left, right = 20 * mm, W - 20 * mm
    tipo_map = {"decimo": "Recibo de 13º Salário", "ferias": "Recibo de Férias"}
    titulo = tipo_map.get(holerite.get("type", "mensal"), "Holerite / Recibo de Pagamento")

    _recibo_header(c, W, H, left, right, titulo)
    y = _recibo_parties(c, H, left, company_name, employee, holerite)
    y = _recibo_items(c, W, H, left, right, y)
    y = _recibo_item_rows(c, W, H, left, right, y, holerite.get("items", []))
    _recibo_totals(c, left, right, y, holerite)

    c.setFillColor(_PDF_GREY)
    c.setFont("Helvetica", 7)
    c.drawCentredString(W / 2, 15 * mm, "Documento gerado eletronicamente por Nexo Pessoas — este recibo não substitui documentos oficiais de RH/contabilidade.")
    c.showPage()
    c.save()
    return buf.getvalue()


@api_router.get("/holerite/{holerite_id}/pdf")
async def holerite_pdf(holerite_id: str, user: dict = Depends(get_current_user)):
    h = await db.holerites.find_one({"id": holerite_id}, {"_id": 0})
    if not h:
        raise HTTPException(404, "Holerite não encontrado")
    if user["role"] == "employee" and h.get("employee_id") != user["id"]:
        raise HTTPException(403, "Acesso negado")
    if user["role"] == "company" and h.get("company_id") != user["id"]:
        raise HTTPException(403, "Acesso negado")
    emp = await db.users.find_one({"_id": ObjectId(h["employee_id"])})
    company = await db.users.find_one({"_id": ObjectId(h["company_id"])})
    pdf = build_recibo_pdf(company.get("name") if company else "", emp or {}, h)
    fname = f"recibo_{h.get('type', 'mensal')}_{holerite_id[:8]}.pdf"
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{fname}"'})


# ================= NOTIFICATIONS / PUSH =================
def web_push_enabled() -> bool:
    return bool(VAPID_PUBLIC_KEY and VAPID_PRIVATE_PEM)


def _send_web_push_sync(sub: dict, payload: dict) -> bool:
    try:
        webpush(
            subscription_info={"endpoint": sub["endpoint"], "keys": sub["keys"]},
            data=json.dumps(payload),
            vapid_private_key=VAPID_PRIVATE_PEM,
            vapid_claims={"sub": VAPID_SUBJECT},
            ttl=3600,
        )
        return True
    except WebPushException as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        if status in (404, 410):
            return False
        logging.warning("web push failed: %s", exc)
        return True
    except Exception:
        logging.exception("web push error")
        return True


async def notify_user(user_id: str, ntype: str, title: str, body: str, url: str = "/app", data: dict = None, category: str = None):
    """Cria a notificação in-app e dispara Web Push (respeitando as preferências do usuário)."""
    cat = category or ntype
    if cat in ("holerite", "contrato", "ponto"):
        try:
            u = await db.users.find_one({"_id": ObjectId(user_id)}, {"notif_prefs": 1})
            prefs = (u or {}).get("notif_prefs") or {}
            if prefs.get(cat) is False:
                return
        except Exception:
            pass
    doc = {"id": str(uuid.uuid4()), "user_id": user_id, "type": ntype, "title": title,
           "body": body, "url": url, "data": data or {}, "read": False,
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.notifications.insert_one(dict(doc))
    if not web_push_enabled():
        return
    payload = {"notificationId": doc["id"], "title": title, "body": body, "url": url, "data": data or {}}
    subs = await db.push_subscriptions.find({"user_id": user_id, "platform": "web"}).to_list(None)
    for sub in subs:
        ok = await asyncio.to_thread(_send_web_push_sync, sub, payload)
        if not ok:
            await db.push_subscriptions.delete_one({"_id": sub["_id"]})


class WebSubscriptionIn(BaseModel):
    endpoint: str
    keys: dict


@api_router.get("/push/config")
async def push_config():
    return {"vapidPublicKey": VAPID_PUBLIC_KEY, "enabled": web_push_enabled()}


@api_router.post("/push/web-subscriptions")
async def save_web_subscription(sub: WebSubscriptionIn, user: dict = Depends(get_current_user)):
    await db.push_subscriptions.update_one(
        {"user_id": user["id"], "endpoint": sub.endpoint},
        {"$set": {"user_id": user["id"], "platform": "web", "endpoint": sub.endpoint,
                  "keys": sub.keys, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )
    return {"ok": True}


class NativeRegIn(BaseModel):
    platform: str
    token: str


@api_router.post("/push/native-registration")
async def save_native_registration(reg: NativeRegIn, user: dict = Depends(get_current_user)):
    if reg.platform not in ("ios", "android"):
        raise HTTPException(400, "plataforma inválida")
    await db.push_subscriptions.update_one(
        {"user_id": user["id"], "token": reg.token},
        {"$set": {"user_id": user["id"], "platform": reg.platform, "token": reg.token,
                  "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )
    return {"ok": True}


@api_router.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    rows = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    unread = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    return {"notifications": rows, "unread": unread}


@api_router.post("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": notification_id, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}


@api_router.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


@api_router.post("/notifications/test")
async def test_notification(user: dict = Depends(get_current_user)):
    await notify_user(user["id"], "teste", "Notificação de teste",
                      "As notificações estão funcionando! 🎉", "/app")
    return {"ok": True}


DEFAULT_NOTIF_PREFS = {"holerite": True, "contrato": True, "ponto": True}


class NotifPrefsIn(BaseModel):
    holerite: bool = True
    contrato: bool = True
    ponto: bool = True


@api_router.get("/notifications/preferences")
async def get_notif_prefs(user: dict = Depends(get_current_user)):
    u = await db.users.find_one({"_id": ObjectId(user["id"])}, {"notif_prefs": 1})
    prefs = {**DEFAULT_NOTIF_PREFS, **((u or {}).get("notif_prefs") or {})}
    return {"preferences": prefs}


@api_router.put("/notifications/preferences")
async def set_notif_prefs(data: NotifPrefsIn, user: dict = Depends(get_current_user)):
    prefs = data.model_dump()
    await db.users.update_one({"_id": ObjectId(user["id"])}, {"$set": {"notif_prefs": prefs}})
    return {"preferences": prefs}



def _holerite_label(h: dict) -> str:
    return {"decimo": "13º Salário", "ferias": "Férias"}.get(h.get("type", "mensal"), "Holerite")


async def send_holerite_email(company: dict, emp: dict, h: dict, pdf: bytes) -> dict:
    """Envia o recibo em PDF por e-mail. Retorna status; faz fallback se Resend não configurado."""
    if not RESEND_API_KEY:
        return {"sent": False, "reason": "resend_nao_configurado"}
    if not emp.get("email"):
        return {"sent": False, "reason": "funcionario_sem_email"}
    label = _holerite_label(h)
    company_name = company.get("name") if company else "sua empresa"
    html = f"""
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto">
      <div style="background:#173B67;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0">
        <h2 style="margin:0">Nexo Pessoas</h2>
        <p style="margin:4px 0 0">{label} — {h.get('reference','')}</p>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:24px;border-radius:0 0 12px 12px">
        <p>Olá, <strong>{emp.get('name','')}</strong>.</p>
        <p>Sua folha de <strong>{label} ({h.get('reference','')})</strong> foi validada por {company_name}.</p>
        <p>Valor líquido: <strong style="color:#20B486">{_fmt_brl(h.get('net',0))}</strong></p>
        <p>O recibo em PDF está anexado a este e-mail.</p>
        <p style="color:#64748b;font-size:12px;margin-top:24px">Enviado automaticamente por Nexo Pessoas.</p>
      </div>
    </div>"""
    params = {
        "from": SENDER_EMAIL,
        "to": [emp["email"]],
        "subject": f"{label} {h.get('reference','')} — Nexo Pessoas",
        "html": html,
        "attachments": [{
            "filename": f"recibo_{h.get('type','mensal')}_{h['id'][:8]}.pdf",
            "content": base64.b64encode(pdf).decode("ascii"),
        }],
    }
    try:
        res = await asyncio.to_thread(resend.Emails.send, params)
        return {"sent": True, "email_id": res.get("id") if isinstance(res, dict) else None}
    except Exception as e:
        logging.exception("resend send failed")
        return {"sent": False, "reason": str(e)}


@api_router.get("/company/holerites")
async def company_holerites(user: dict = Depends(require_role("company"))):
    recs = await db.holerites.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(300)
    emp_ids = list({r["employee_id"] for r in recs})
    names = {}
    for eid in emp_ids:
        try:
            u = await db.users.find_one({"_id": ObjectId(eid)}, {"name": 1})
            if u:
                names[eid] = u.get("name")
        except Exception:
            pass
    for r in recs:
        r["employee_name"] = names.get(r["employee_id"], "")
    return {"holerites": recs}


@api_router.post("/company/holerite/{holerite_id}/validate")
async def validate_holerite(holerite_id: str, user: dict = Depends(require_role("company"))):
    h = await db.holerites.find_one({"id": holerite_id, "company_id": user["id"]}, {"_id": 0})
    if not h:
        raise HTTPException(404, "Holerite não encontrado")
    emp = await db.users.find_one({"_id": ObjectId(h["employee_id"])})
    company = await db.users.find_one({"_id": ObjectId(h["company_id"])})
    pdf = build_recibo_pdf(company.get("name") if company else "", emp or {}, h)
    email_res = await send_holerite_email(company, emp or {}, h, pdf)
    email_status = "enviado" if email_res.get("sent") else ("pendente" if email_res.get("reason") == "resend_nao_configurado" else "falhou")
    await db.holerites.update_one({"id": holerite_id}, {"$set": {
        "status": "validada", "email_status": email_status,
        "validated_at": datetime.now(timezone.utc).isoformat(),
        "email_detail": email_res.get("reason") or email_res.get("email_id") or "",
    }})
    doc = await db.holerites.find_one({"id": holerite_id}, {"_id": 0})
    await notify_user(h["employee_id"], "holerite",
                      f"{_holerite_label(h)} disponível",
                      f"Sua folha de {h.get('reference','')} foi validada. Líquido {_fmt_brl(h.get('net',0))}.",
                      "/app", {"holerite_id": holerite_id})
    msg = "Folha validada e recibo enviado por e-mail" if email_status == "enviado" else (
        "Folha validada. Envio de e-mail pendente: configure RESEND_API_KEY no .env do backend." if email_status == "pendente"
        else "Folha validada, mas houve falha no envio do e-mail.")
    return {"message": msg, "holerite": doc, "email": email_res}


class ReconcileInput(BaseModel):
    reference: str
    csv: str  # conteúdo do CSV da contabilidade


def _parse_num(v) -> float:
    if v is None:
        return 0.0
    s = str(v).strip().replace("R$", "").replace(" ", "")
    if not s:
        return 0.0
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        return round(float(s), 2)
    except ValueError:
        return 0.0


async def _reconcile_index(company_id: str, reference: str):
    """Indexa holerites mensais da competência por e-mail e por nome."""
    hols = await db.holerites.find({"company_id": company_id, "reference": reference,
                                    "type": "mensal"}, {"_id": 0}).to_list(1000)
    by_email, by_name = {}, {}
    for h in hols:
        emp = await db.users.find_one({"_id": ObjectId(h["employee_id"])}, {"name": 1, "email": 1})
        if emp:
            h["_emp_name"] = emp.get("name", "")
            h["_emp_email"] = (emp.get("email") or "").lower()
            by_email[h["_emp_email"]] = h
            by_name[(emp.get("name") or "").strip().lower()] = h
    return by_email, by_name


def _reconcile_compare(h: dict, acc: dict, tol: float):
    """Compara valores contábeis (acc) contra o sistema; retorna (fields, has_divergence)."""
    sys_vals = {"inss": h.get("inss", 0), "irrf": h.get("irrf", 0),
                "fgts": round(h.get("gross", 0) * 0.08, 2), "net": h.get("net", 0)}
    fields = {}
    has_div = False
    for k in ("inss", "irrf", "fgts", "net"):
        d = round(acc[k] - sys_vals[k], 2)
        ok = abs(d) <= tol
        if not ok:
            has_div = True
        fields[k] = {"system": sys_vals[k], "accounting": acc[k], "diff": d, "ok": ok}
    return fields, has_div


@api_router.post("/company/payroll/reconcile")
async def reconcile_payroll(data: ReconcileInput, user: dict = Depends(require_role("company"))):
    import csv as csvmod
    reader = csvmod.DictReader(io.StringIO(data.csv.strip()))
    if not reader.fieldnames:
        raise HTTPException(400, "CSV vazio ou inválido")
    norm = {f: (f or "").strip().lower() for f in reader.fieldnames}

    def col(row, *keys):
        for k in keys:
            for orig, low in norm.items():
                if low == k:
                    return row.get(orig)
        return None

    by_email, by_name = await _reconcile_index(user["id"], data.reference)

    TOL = 0.5
    rows_out, total_div = [], 0
    for row in reader:
        email = (col(row, "email", "e-mail") or "").strip().lower()
        name = (col(row, "funcionario", "funcionário", "nome", "name") or "").strip().lower()
        h = by_email.get(email) or by_name.get(name)
        acc = {
            "inss": _parse_num(col(row, "inss")),
            "irrf": _parse_num(col(row, "irrf", "ir")),
            "fgts": _parse_num(col(row, "fgts")),
            "net": _parse_num(col(row, "liquido", "líquido", "net", "salario_liquido")),
        }
        if not h:
            rows_out.append({"employee": name or email, "matched": False,
                             "message": "Sem holerite correspondente no sistema", "accounting": acc})
            total_div += 1
            continue
        diffs, has_div = _reconcile_compare(h, acc, TOL)
        if has_div:
            total_div += 1
        rows_out.append({"employee": h.get("_emp_name") or email, "matched": True,
                         "has_divergence": has_div, "fields": diffs})
    return {"reference": data.reference, "count": len(rows_out),
            "divergences": total_div, "rows": rows_out}




# ================= ATESTADO =================
class AtestadoInput(BaseModel):
    start_date: str = ""
    end_date: str = ""
    reason: str = ""
    note: str = ""
    image_base64: str = ""


@api_router.post("/atestado")
async def submit_atestado(data: AtestadoInput, user: dict = Depends(require_role("employee"))):
    image_path = None
    ai_analysis = None
    if data.image_base64:
        image_path = save_image_b64(user["id"], data.image_base64, "atestados")
        try:
            ai_analysis = await ai_vision_json(
                "Você é um assistente de RH/DP que lê atestados médicos brasileiros. Responda só JSON.",
                "Leia a foto do atestado médico e retorne {\"start_date\": \"YYYY-MM-DD\", "
                "\"end_date\": \"YYYY-MM-DD\", \"days\": int, \"cid\": str, \"doctor\": str, "
                "\"suggested_abono_hours\": number (dias x 8), \"valid\": bool (parece um atestado legítimo), "
                "\"confidence\": int (0-100), \"recommendation\": str (recomendação curta ao RH)}. "
                "Se um campo não for legível, use string vazia ou 0.",
                [data.image_base64])
        except Exception as e:
            logging.exception("atestado ai failed")
            ai_analysis = {"error": str(e)}
    doc = {"id": str(uuid.uuid4()), "employee_id": user["id"], "employee_name": user["name"],
           "company_id": user.get("company_id"),
           "start_date": data.start_date or (ai_analysis or {}).get("start_date", ""),
           "end_date": data.end_date or (ai_analysis or {}).get("end_date", ""),
           "reason": data.reason, "note": data.note, "image_path": image_path,
           "ai_analysis": ai_analysis, "status": "em_analise", "abono_hours": None,
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.atestados.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Atestado enviado", "atestado": doc}


@api_router.get("/atestado/me")
async def my_atestados(user: dict = Depends(require_role("employee"))):
    recs = await db.atestados.find({"employee_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"atestados": recs}


@api_router.get("/company/atestados")
async def company_atestados(user: dict = Depends(require_role("company"))):
    recs = await db.atestados.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"atestados": recs}


class AtestadoDecision(BaseModel):
    decision: str  # abonado | rejeitado
    abono_hours: Optional[float] = None


@api_router.post("/company/atestados/{atestado_id}/decision")
async def decide_atestado(atestado_id: str, data: AtestadoDecision, user: dict = Depends(require_role("company"))):
    at = await db.atestados.find_one({"id": atestado_id, "company_id": user["id"]})
    if not at:
        raise HTTPException(404, "Atestado não encontrado")
    status = "abonado" if data.decision == "abonado" else "rejeitado"
    await db.atestados.update_one({"id": atestado_id},
        {"$set": {"status": status, "abono_hours": data.abono_hours if status == "abonado" else 0,
                  "decided_at": datetime.now(timezone.utc).isoformat()}})
    return {"message": f"Atestado {status}", "status": status, "abono_hours": data.abono_hours}


# ================= EXAME OCUPACIONAL (ASO) =================
_ASO_TYPES = {"admissional": "Admissional", "periodico": "Periódico",
              "demissional": "Demissional", "retorno": "Retorno ao trabalho",
              "mudanca_funcao": "Mudança de função"}


class ASOInput(BaseModel):
    person_id: str
    exam_type: str = "admissional"
    clinic_name: str
    clinic_address: str = ""
    scheduled_at: str  # ISO datetime
    notes: str = ""


class ASOResult(BaseModel):
    status: str = "realizado"  # realizado | cancelado
    result: str = ""  # apto | inapto | apto_com_restricao


def _aso_dt_label(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00")).strftime("%d/%m/%Y às %H:%M")
    except (ValueError, AttributeError):
        return iso or "-"


@api_router.post("/company/aso")
async def create_aso(data: ASOInput, user: dict = Depends(require_role("company"))):
    if data.exam_type not in _ASO_TYPES:
        raise HTTPException(400, "Tipo de exame inválido")
    person = await db.users.find_one({"_id": ObjectId(data.person_id)})
    if not person:
        raise HTTPException(404, "Pessoa não encontrada")
    doc = {"id": str(uuid.uuid4()), "company_id": user["id"], "company_name": user.get("name", ""),
           "person_id": data.person_id, "person_name": person.get("name", ""),
           "person_email": person.get("email", ""), "person_role": person.get("role", ""),
           "exam_type": data.exam_type, "clinic_name": data.clinic_name,
           "clinic_address": data.clinic_address, "scheduled_at": data.scheduled_at,
           "notes": data.notes, "status": "agendado", "result": "",
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.aso_exams.insert_one(dict(doc))
    doc.pop("_id", None)
    await notify_user(data.person_id, "aso", "Exame ocupacional (ASO) agendado",
                      f"{_ASO_TYPES[data.exam_type]} em {data.clinic_name} — {_aso_dt_label(data.scheduled_at)}. "
                      "Baixe a guia de encaminhamento no app.",
                      "/app", {"aso_id": doc["id"]}, category="aso")
    return {"message": "Exame ASO agendado e enviado ao candidato", "aso": doc}


@api_router.get("/company/aso")
async def list_company_aso(user: dict = Depends(require_role("company"))):
    recs = await db.aso_exams.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(300)
    return {"exams": recs}


@api_router.get("/aso/me")
async def list_my_aso(user: dict = Depends(get_current_user)):
    recs = await db.aso_exams.find({"person_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"exams": recs}


@api_router.post("/company/aso/{aso_id}/result")
async def set_aso_result(aso_id: str, data: ASOResult, user: dict = Depends(require_role("company"))):
    exam = await db.aso_exams.find_one({"id": aso_id, "company_id": user["id"]})
    if not exam:
        raise HTTPException(404, "Exame não encontrado")
    await db.aso_exams.update_one({"id": aso_id},
        {"$set": {"status": data.status, "result": data.result,
                  "updated_at": datetime.now(timezone.utc).isoformat()}})
    if data.result:
        await notify_user(exam["person_id"], "aso", "Resultado do exame ocupacional",
                          f"Seu ASO ({_ASO_TYPES.get(exam.get('exam_type',''), 'exame')}) foi concluído: "
                          f"{data.result.replace('_', ' ')}.", "/app", {"aso_id": aso_id}, category="aso")
    return {"message": "Resultado registrado", "status": data.status, "result": data.result}


def build_aso_guia_pdf(exam: dict) -> bytes:
    buf = io.BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=A4)
    W, H = A4
    left, right = 20 * mm, W - 20 * mm
    _recibo_header(c, W, H, left, right, "Guia de Encaminhamento — Exame Ocupacional (ASO)")
    y = H - 45 * mm
    c.setFillColor(colors.black)
    fields = [
        ("Empresa:", exam.get("company_name", "-")),
        ("Colaborador(a):", f"{exam.get('person_name', '-')}  ({exam.get('person_email', '')})"),
        ("Tipo de exame:", _ASO_TYPES.get(exam.get("exam_type", ""), exam.get("exam_type", "-"))),
        ("Clínica / Local:", exam.get("clinic_name", "-")),
        ("Endereço:", exam.get("clinic_address", "-") or "-"),
        ("Data e hora:", _aso_dt_label(exam.get("scheduled_at", ""))),
    ]
    for label, value in fields:
        c.setFont("Helvetica-Bold", 10)
        c.drawString(left, y, label)
        c.setFont("Helvetica", 10)
        c.drawString(left + 42 * mm, y, str(value))
        y -= 8 * mm
    if exam.get("notes"):
        y -= 2 * mm
        c.setFont("Helvetica-Bold", 10)
        c.drawString(left, y, "Observações:")
        y -= 6 * mm
        c.setFont("Helvetica", 9)
        c.drawString(left, y, str(exam["notes"])[:110])
        y -= 8 * mm
    y -= 6 * mm
    c.setStrokeColor(_PDF_GREY)
    c.line(left, y, right, y)
    y -= 10 * mm
    c.setFont("Helvetica", 9)
    c.setFillColor(_PDF_GREY)
    c.drawString(left, y, "Apresente esta guia na clínica na data agendada. Leve um documento oficial com foto.")
    c.setFont("Helvetica", 7)
    c.drawCentredString(W / 2, 15 * mm, "Documento gerado eletronicamente por Nexo Pessoas — guia de encaminhamento para exame ocupacional.")
    c.showPage()
    c.save()
    return buf.getvalue()


@api_router.get("/aso/{aso_id}/pdf")
async def aso_pdf(aso_id: str, user: dict = Depends(get_current_user)):
    exam = await db.aso_exams.find_one({"id": aso_id}, {"_id": 0})
    if not exam:
        raise HTTPException(404, "Exame não encontrado")
    if user["role"] == "company" and exam.get("company_id") != user["id"]:
        raise HTTPException(403, "Acesso negado")
    if user["role"] in ("candidate", "employee") and exam.get("person_id") != user["id"]:
        raise HTTPException(403, "Acesso negado")
    pdf = build_aso_guia_pdf(exam)
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="guia_aso_{aso_id[:8]}.pdf"'})



# ================= FILE DOWNLOAD =================
@api_router.get("/files/{path:path}")
async def download_file(path: str, user: dict = Depends(get_current_user)):
    data: bytes = b""
    content_type: str = "application/octet-stream"
    try:
        data, content_type = get_object(path)
    except Exception:
        raise HTTPException(404, "Arquivo não encontrado")
    return Response(content=data, media_type=content_type)


# ================= FEED =================
class PostInput(BaseModel):
    type: str = "noticia"  # noticia | meta | aniversario
    title: str
    content: str = ""
    image_url: str = ""


class CommentInput(BaseModel):
    text: str


@api_router.post("/feed")
async def create_post(data: PostInput, user: dict = Depends(require_role("company", "admin"))):
    doc = {"id": str(uuid.uuid4()), "company_id": user["id"], "author_id": user["id"],
           "author_name": user["name"], "type": data.type, "title": data.title,
           "content": data.content, "image_url": data.image_url, "likes": [], "comments": [],
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.posts.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Publicado", "post": doc}


@api_router.get("/feed")
async def get_feed(user: dict = Depends(get_current_user)):
    cid = company_id_of(user)
    if not cid:
        return {"posts": []}
    posts = await db.posts.find({"company_id": cid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    for p in posts:
        p["liked_by_me"] = user["id"] in p.get("likes", [])
        p["like_count"] = len(p.get("likes", []))
    return {"posts": posts}


@api_router.post("/feed/{post_id}/like")
async def like_post(post_id: str, user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(404, "Publicação não encontrada")
    likes = set(post.get("likes", []))
    if user["id"] in likes:
        likes.discard(user["id"])
    else:
        likes.add(user["id"])
    await db.posts.update_one({"id": post_id}, {"$set": {"likes": list(likes)}})
    return {"like_count": len(likes), "liked": user["id"] in likes}


@api_router.post("/feed/{post_id}/comment")
async def comment_post(post_id: str, data: CommentInput, user: dict = Depends(get_current_user)):
    comment = {"id": str(uuid.uuid4()), "author_id": user["id"], "author_name": user["name"],
               "text": data.text, "created_at": datetime.now(timezone.utc).isoformat()}
    res = await db.posts.update_one({"id": post_id}, {"$push": {"comments": comment}})
    if res.matched_count == 0:
        raise HTTPException(404, "Publicação não encontrada")
    return {"comment": comment}


# ================= BENEFÍCIOS (cartões) =================
# Conectores por provedor. Modo MOCK/sandbox até credenciais reais (contrato B2B por provedor).
BENEFIT_PROVIDERS = [
    {"id": "caju", "name": "Caju", "color": "#00E0A4", "categories": ["VR", "VA", "VT", "Mobilidade", "Saude", "HomeOffice", "Cultura"]},
    {"id": "ticket", "name": "Ticket (Edenred)", "color": "#E2001A", "categories": ["VR", "VA", "VT"]},
    {"id": "alelo", "name": "Alelo", "color": "#00AA4F", "categories": ["VR", "VA", "VT", "Mobilidade"]},
    {"id": "ifood", "name": "iFood Benefícios", "color": "#EA1D2C", "categories": ["VR", "VA"]},
    {"id": "vr", "name": "VR (Pluxee)", "color": "#1E22AA", "categories": ["VR", "VA", "VT"]},
    {"id": "flash", "name": "Flash", "color": "#FF3B6B", "categories": ["VR", "VA", "VT", "Mobilidade", "Saude", "HomeOffice"]},
    {"id": "sodexo", "name": "Sodexo/Pluxee", "color": "#D2001A", "categories": ["VR", "VA", "VT"]},
]
BENEFIT_PROVIDER_IDS = {p["id"] for p in BENEFIT_PROVIDERS}


def provider_mode(provider_id: str) -> str:
    # Ativa modo "live" se houver credencial no ambiente: BENEFIT_<PROVIDER>_API_KEY
    return "live" if os.environ.get(f"BENEFIT_{provider_id.upper()}_API_KEY") else "mock"


def provider_issue_card(provider_id: str, employee_id: str) -> dict:
    # MOCK: emite um cartão virtual. Em modo live, chamaria a API do provedor.
    last4 = str(abs(hash(provider_id + employee_id)) % 10000).zfill(4)
    return {"card_number_masked": f"•••• •••• •••• {last4}", "provider_ref": f"{provider_id}_{uuid.uuid4().hex[:10]}",
            "mode": provider_mode(provider_id)}


def provider_recharge(provider_id: str, card: dict, amounts: dict) -> dict:
    # MOCK: confirma a recarga. Em modo live, chamaria a API do provedor e retornaria o status real.
    return {"status": "confirmado", "provider_ref": f"rchg_{uuid.uuid4().hex[:10]}",
            "mode": provider_mode(provider_id), "amount": round(sum(amounts.values()), 2)}


class BenefitAssign(BaseModel):
    employee_id: str
    provider: str
    categories: dict  # {"VR": 800.0, "VT": 250.0}
    coparticipation_pct: float = 0  # % de coparticipação do funcionário (descontado na folha)


@api_router.get("/benefits/providers")
async def benefits_providers(user: dict = Depends(get_current_user)):
    return {"providers": [{**p, "mode": provider_mode(p["id"])} for p in BENEFIT_PROVIDERS]}


@api_router.post("/benefits/assign")
async def benefits_assign(data: BenefitAssign, user: dict = Depends(require_role("company"))):
    if company_plan_level(user) < 2:
        raise HTTPException(402, "A gestão de benefícios exige o plano Intermediário ou superior.")
    if data.provider not in BENEFIT_PROVIDER_IDS:
        raise HTTPException(400, "Provedor não suportado")
    emp = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    categories = {k: float(v) for k, v in data.categories.items() if float(v or 0) > 0}
    copart = round(float(data.coparticipation_pct or 0), 2)
    existing = await db.benefit_cards.find_one({"company_id": user["id"], "employee_id": data.employee_id, "provider": data.provider})
    if existing:
        await db.benefit_cards.update_one({"id": existing["id"]},
            {"$set": {"categories": categories, "coparticipation_pct": copart}})
        card = await db.benefit_cards.find_one({"id": existing["id"]}, {"_id": 0})
    else:
        issued = provider_issue_card(data.provider, data.employee_id)
        card = {"id": str(uuid.uuid4()), "company_id": user["id"], "employee_id": data.employee_id,
                "employee_name": emp.get("name"), "provider": data.provider,
                "card_number_masked": issued["card_number_masked"], "provider_ref": issued["provider_ref"],
                "categories": categories, "coparticipation_pct": copart,
                "balances": {k: 0.0 for k in categories},
                "status": "ativo", "mode": issued["mode"], "created_at": datetime.now(timezone.utc).isoformat()}
        await db.benefit_cards.insert_one(dict(card))
        card.pop("_id", None)
    return {"message": "Benefício atribuído", "card": card}


@api_router.get("/benefits/company")
async def benefits_company(user: dict = Depends(require_role("company"))):
    cards = await db.benefit_cards.find({"company_id": user["id"]}, {"_id": 0}).to_list(1000)
    return {"cards": cards}


class RechargeInput(BaseModel):
    card_id: Optional[str] = None  # None = recarregar todos


@api_router.post("/benefits/recharge")
async def benefits_recharge(data: RechargeInput, user: dict = Depends(require_role("company"))):
    if company_plan_level(user) < 2:
        raise HTTPException(402, "A gestão de benefícios exige o plano Intermediário ou superior.")
    q = {"company_id": user["id"], "status": "ativo"}
    if data.card_id:
        q["id"] = data.card_id
    cards = await db.benefit_cards.find(q).to_list(1000)
    if not cards:
        raise HTTPException(404, "Nenhum cartão para recarregar")
    order_id = str(uuid.uuid4())
    total = 0.0
    results = []
    now = datetime.now(timezone.utc).isoformat()
    for card in cards:
        amounts = card.get("categories", {})
        res = provider_recharge(card["provider"], card, amounts)
        new_balances = {k: round(card.get("balances", {}).get(k, 0) + v, 2) for k, v in amounts.items()}
        await db.benefit_cards.update_one({"id": card["id"]}, {"$set": {"balances": new_balances}})
        await db.benefit_transactions.insert_one({
            "id": str(uuid.uuid4()), "order_id": order_id, "company_id": user["id"],
            "employee_id": card["employee_id"], "card_id": card["id"], "provider": card["provider"],
            "type": "recarga", "amounts": amounts, "total": round(sum(amounts.values()), 2),
            "provider_ref": res["provider_ref"], "mode": res["mode"], "created_at": now})
        total += sum(amounts.values())
        results.append({"employee_name": card.get("employee_name"), "provider": card["provider"],
                        "total": round(sum(amounts.values()), 2), "mode": res["mode"]})
    await db.benefit_orders.insert_one({
        "id": order_id, "company_id": user["id"], "cards": len(cards), "total": round(total, 2),
        "status": "processado", "created_at": now})
    return {"message": f"Recarga processada ({len(cards)} cartão(ões))", "order_id": order_id,
            "total": round(total, 2), "results": results}


@api_router.get("/benefits/orders")
async def benefits_orders(user: dict = Depends(require_role("company"))):
    orders = await db.benefit_orders.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"orders": orders}


@api_router.get("/benefits/me")
async def benefits_me(user: dict = Depends(require_role("employee"))):
    cards = await db.benefit_cards.find({"employee_id": user["id"]}, {"_id": 0}).to_list(100)
    txs = await db.benefit_transactions.find({"employee_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    provider_map = {p["id"]: p for p in BENEFIT_PROVIDERS}
    for c in cards:
        c["provider_meta"] = provider_map.get(c["provider"], {})
    return {"cards": cards, "transactions": txs}


# ---- API para sistemas externos (chave por empresa) ----
@api_router.post("/benefits/api-key")
async def gen_benefits_api_key(user: dict = Depends(require_role("company"))):
    key = "nxb_" + secrets.token_urlsafe(24)
    await db.users.update_one({"_id": ObjectId(user["id"])}, {"$set": {"benefits_api_key": key}})
    return {"api_key": key, "usage": "Envie no header X-API-Key para GET /api/partner/benefits?employee_email="}


@api_router.get("/partner/benefits")
async def partner_benefits(employee_email: Optional[str] = None, x_api_key: str = Header(None)):
    if not x_api_key:
        raise HTTPException(401, "X-API-Key obrigatório")
    company = await db.users.find_one({"benefits_api_key": x_api_key, "role": "company"})
    if not company:
        raise HTTPException(401, "Chave inválida")
    q = {"company_id": str(company["_id"])}
    if employee_email:
        emp = await db.users.find_one({"email": employee_email.lower(), "company_id": str(company["_id"])})
        if not emp:
            raise HTTPException(404, "Funcionário não encontrado")
        q["employee_id"] = str(emp["_id"])
    cards = await db.benefit_cards.find(q, {"_id": 0, "provider_ref": 0}).to_list(1000)
    return {"company": company.get("name"), "cards": cards}


# ================= 13º, FÉRIAS (cálculo) e CONTRATOS =================
class DecimoInput(BaseModel):
    employee_id: str
    gross: float
    months: int = 12  # meses trabalhados no ano


class FeriasCalcInput(BaseModel):
    employee_id: str
    gross: float
    days: int = 30


async def _save_holerite(user, spec):
    gross, inss, irrf = spec["gross"], spec["inss"], spec["irrf"]
    items = [{"label": "Base", "type": "provento", "value": round(gross, 2)}] + spec.get("extra_items", []) + [
        {"label": "INSS", "type": "desconto", "value": inss},
        {"label": "IRRF", "type": "desconto", "value": irrf}]
    doc = {"id": str(uuid.uuid4()), "employee_id": spec["employee_id"], "company_id": user["id"],
           "reference": spec["reference"], "type": spec["type"], "gross": round(gross, 2),
           "deductions": round(inss + irrf, 2), "net": round(spec["net"], 2),
           "inss": inss, "irrf": irrf, "items": items,
           "status": "rascunho", "email_status": "nao_enviado",
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.holerites.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@api_router.post("/company/holerite/decimo")
async def holerite_decimo(data: DecimoInput, user: dict = Depends(require_role("company"))):
    emp = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    valor = round(data.gross * (data.months / 12), 2)
    inss = calc_inss(valor)
    irrf = calc_irrf(valor - inss)
    net = round(valor - inss - irrf, 2)
    doc = await _save_holerite(user, {
        "employee_id": data.employee_id, "reference": f"13º ({data.months}/12)", "type": "decimo",
        "gross": valor, "inss": inss, "irrf": irrf, "net": net,
        "extra_items": [{"label": f"13º proporcional ({data.months}/12 avos)", "type": "info", "value": valor}]})
    return {"message": "13º calculado", "holerite": doc}


@api_router.post("/company/holerite/ferias")
async def holerite_ferias(data: FeriasCalcInput, user: dict = Depends(require_role("company"))):
    emp = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    base = round(data.gross / 30 * data.days, 2)
    terco = round(base / 3, 2)
    bruto = round(base + terco, 2)
    inss = calc_inss(bruto)
    irrf = calc_irrf(bruto - inss)
    net = round(bruto - inss - irrf, 2)
    doc = await _save_holerite(user, {
        "employee_id": data.employee_id, "reference": f"Férias ({data.days}d)", "type": "ferias",
        "gross": bruto, "inss": inss, "irrf": irrf, "net": net,
        "extra_items": [{"label": f"Férias {data.days} dias", "type": "provento", "value": base},
                        {"label": "1/3 constitucional", "type": "provento", "value": terco}]})
    return {"message": "Férias calculadas", "holerite": doc}


class ContractInput(BaseModel):
    employee_id: str
    salary: float
    role: str = ""


def build_contract(company_name, emp, salary, role, ctype):
    role = role or emp.get("position", "Colaborador")
    today = datetime.now(timezone.utc).strftime("%d/%m/%Y")
    header = "CONTRATO DE TRABALHO (CLT)" if ctype == "CLT" else "CONTRATO DE PRESTAÇÃO DE SERVIÇOS (PJ)"
    party = "EMPREGADO" if ctype == "CLT" else "CONTRATADO (PJ)"
    body = f"""{header}

CONTRATANTE: {company_name}
{party}: {emp.get('name')} — {emp.get('email')}

Cargo/Função: {role}
Tipo de contrato: {ctype}
Remuneração: R$ {salary:,.2f}
Data: {today}

CLÁUSULA 1ª — O presente contrato tem por objeto a {'prestação de serviços autônomos' if ctype=='PJ' else 'contratação sob o regime da CLT'} na função de {role}.
CLÁUSULA 2ª — A remuneração {'mensal' if ctype=='CLT' else 'pelos serviços'} será de R$ {salary:,.2f}.
CLÁUSULA 3ª — {'O período de experiência e demais condições seguem a legislação trabalhista vigente.' if ctype=='CLT' else 'Não há vínculo empregatício, nos termos da legislação aplicável a contratos PJ.'}
CLÁUSULA 4ª — As partes elegem o foro da comarca da sede da CONTRATANTE.

Ao assinar eletronicamente, as partes declaram concordância com todos os termos acima."""
    return header, body


@api_router.post("/company/contracts")
async def create_contract(data: ContractInput, user: dict = Depends(require_role("company"))):
    emp = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    ctype = emp.get("contract_type", "CLT")
    title, body = build_contract(user["name"], emp, data.salary, data.role, ctype)
    doc = {"id": str(uuid.uuid4()), "company_id": user["id"], "employee_id": data.employee_id,
           "employee_name": emp.get("name"), "title": title, "contract_type": ctype,
           "salary": data.salary, "body": body, "status": "aguardando_assinatura",
           "signature": None, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.contracts.insert_one(dict(doc))
    doc.pop("_id", None)
    await notify_user(data.employee_id, "contrato", "Contrato pronto para assinar",
                      f"Seu {title} está disponível. Abra o app para assinar.",
                      "/app", {"contract_id": doc["id"]})
    return {"message": "Contrato gerado e enviado para assinatura", "contract": doc}


@api_router.get("/company/contracts")
async def company_contracts(user: dict = Depends(require_role("company"))):
    recs = await db.contracts.find({"company_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(300)
    return {"contracts": recs}


@api_router.get("/contracts/me")
async def my_contracts(user: dict = Depends(require_role("employee"))):
    recs = await db.contracts.find({"employee_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"contracts": recs}


@api_router.post("/contracts/{cid}/sign")
async def sign_contract(cid: str, request: Request, user: dict = Depends(require_role("employee"))):
    c = await db.contracts.find_one({"id": cid, "employee_id": user["id"]})
    if not c:
        raise HTTPException(404, "Contrato não encontrado")
    if c.get("status") == "assinado":
        raise HTTPException(400, "Contrato já assinado")
    fwd = request.headers.get("x-forwarded-for", "")
    ip = fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "")
    signature = {"signed_by": user["name"], "email": user["email"], "ip": ip,
                 "signed_at": datetime.now(timezone.utc).isoformat(),
                 "hash": secrets.token_hex(16)}
    await db.contracts.update_one({"id": cid}, {"$set": {"status": "assinado", "signature": signature}})
    return {"message": "Contrato assinado eletronicamente", "signature": signature}


# ---- Assinatura certificada (ZapSign) ----
def zapsign_enabled() -> bool:
    return bool(ZAPSIGN_API_TOKEN)


def _zs_headers():
    return {"Authorization": f"Bearer {ZAPSIGN_API_TOKEN}", "Content-Type": "application/json"}


def build_contract_pdf(title: str, body: str) -> bytes:
    buf = io.BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=A4)
    W, H = A4
    left = 20 * mm
    y = H - 25 * mm
    c.setFont("Helvetica-Bold", 13)
    c.drawString(left, y, title[:80])
    y -= 10 * mm
    c.setFont("Helvetica", 10)
    for raw in body.splitlines():
        for chunk in [raw[i:i + 105] for i in range(0, max(len(raw), 1), 105)]:
            if y < 20 * mm:
                c.showPage()
                y = H - 25 * mm
                c.setFont("Helvetica", 10)
            c.drawString(left, y, chunk)
            y -= 6 * mm
    c.showPage()
    c.save()
    return buf.getvalue()


def zapsign_create_doc(name, pdf_bytes, signer_name, signer_email, external_id, redirect_link):
    payload = {
        "name": name[:255],
        "base64_pdf": base64.b64encode(pdf_bytes).decode("ascii"),
        "lang": "pt-br",
        "external_id": external_id,
        "disable_signer_emails": False,
        "signers": [{
            "name": signer_name,
            "email": signer_email,
            "lock_name": True,
            "lock_email": True,
            "external_id": external_id,
            "redirect_link": redirect_link,
        }],
    }
    resp = requests.post(f"{ZAPSIGN_API_BASE}/docs/", json=payload, headers=_zs_headers(), timeout=45)
    resp.raise_for_status()
    return resp.json()


def zapsign_get_doc(token: str):
    resp = requests.get(f"{ZAPSIGN_API_BASE}/docs/{token}/", headers=_zs_headers(), timeout=30)
    resp.raise_for_status()
    return resp.json()


async def _apply_zapsign_status(contract: dict, zdoc: dict):
    status = zdoc.get("status")
    update = {"zapsign_status": status, "updated_at": datetime.now(timezone.utc).isoformat()}
    if status == "signed":
        signer = (zdoc.get("signers") or [{}])[0]
        update["status"] = "assinado"
        update["signature"] = {
            "provider": "zapsign", "certified": True,
            "signed_by": signer.get("name") or contract.get("employee_name"),
            "email": signer.get("email"),
            "doc_token": zdoc.get("token"),
            "signed_file": zdoc.get("signed_file"),
            "signed_at": datetime.now(timezone.utc).isoformat(),
        }
    await db.contracts.update_one({"id": contract["id"]}, {"$set": update})


@api_router.post("/company/contracts/{cid}/certified")
async def send_contract_certified(cid: str, user: dict = Depends(require_role("company"))):
    c = await db.contracts.find_one({"id": cid, "company_id": user["id"]})
    if not c:
        raise HTTPException(404, "Contrato não encontrado")
    if not zapsign_enabled():
        raise HTTPException(400, "Assinatura certificada indisponível: configure ZAPSIGN_API_TOKEN no .env do backend para ativar a validade jurídica (ZapSign).")
    if c.get("zapsign_doc_token"):
        raise HTTPException(400, "Contrato já enviado para assinatura certificada")
    emp = await db.users.find_one({"_id": ObjectId(c["employee_id"])})
    if not emp or not emp.get("email"):
        raise HTTPException(400, "Funcionário sem e-mail para envio")
    pdf = build_contract_pdf(c.get("title", "Contrato"), c.get("body", ""))
    redirect = f"{FRONTEND_URL}/dashboard"
    try:
        zdoc = zapsign_create_doc(c.get("title", "Contrato"), pdf, emp.get("name"), emp["email"], cid, redirect)
    except Exception as e:
        logging.exception("zapsign create failed")
        raise HTTPException(502, f"Falha ao criar documento na ZapSign: {e}")
    signer = (zdoc.get("signers") or [{}])[0]
    upd = {"zapsign_doc_token": zdoc.get("token"), "sign_url": signer.get("sign_url"),
           "certified": True, "zapsign_status": zdoc.get("status", "pending"),
           "status": "aguardando_assinatura_certificada",
           "updated_at": datetime.now(timezone.utc).isoformat()}
    await db.contracts.update_one({"id": cid}, {"$set": upd})
    doc = await db.contracts.find_one({"id": cid}, {"_id": 0})
    await notify_user(c["employee_id"], "contrato", "Assinatura certificada solicitada",
                      f"{c.get('title','Seu contrato')} aguarda sua assinatura com validade jurídica (ZapSign).",
                      "/app", {"contract_id": cid})
    return {"message": "Contrato enviado para assinatura certificada (ZapSign)", "contract": doc}


@api_router.get("/contracts/{cid}/refresh")
async def refresh_contract(cid: str, user: dict = Depends(get_current_user)):
    q = {"id": cid}
    if user["role"] == "employee":
        q["employee_id"] = user["id"]
    elif user["role"] == "company":
        q["company_id"] = user["id"]
    c = await db.contracts.find_one(q)
    if not c:
        raise HTTPException(404, "Contrato não encontrado")
    if c.get("zapsign_doc_token") and zapsign_enabled():
        try:
            zdoc = zapsign_get_doc(c["zapsign_doc_token"])
            await _apply_zapsign_status(c, zdoc)
        except Exception:
            logging.exception("zapsign refresh failed")
    doc = await db.contracts.find_one({"id": cid}, {"_id": 0})
    return {"contract": doc}


@api_router.post("/webhooks/zapsign")
async def zapsign_webhook(request: Request):
    supplied = request.headers.get("x-zapsign-webhook-secret", "")
    if not ZAPSIGN_WEBHOOK_SECRET or not secrets.compare_digest(supplied, ZAPSIGN_WEBHOOK_SECRET):
        raise HTTPException(401, "invalid webhook secret")
    event = await request.json()
    token = event.get("token")
    if not token:
        return {"ok": True}
    c = await db.contracts.find_one({"zapsign_doc_token": token})
    if not c:
        return {"ok": True}
    await _apply_zapsign_status(c, event)
    return {"ok": True}


# ================= PAYMENTS =================
class CheckoutRequest(BaseModel):
    lookup_key: str
    quantity: int = Field(1, ge=1, le=100)
    origin_url: str
    user_id: Optional[str] = None


@api_router.post("/payments/checkout")
async def create_checkout(req: CheckoutRequest):
    prices = stripe.Price.list(lookup_keys=[req.lookup_key], active=True, limit=1).data
    if not prices:
        raise HTTPException(500, f"Price not found: {req.lookup_key}")
    price = prices[0]
    mode = "subscription" if price.recurring else "payment"
    kwargs = dict(
        line_items=[{"price": price.id, "quantity": req.quantity}],
        mode=mode,
        success_url=f"{req.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{req.origin_url}/payment/cancel",
        metadata={"user_id": req.user_id or "", "lookup_key": req.lookup_key},
    )
    # Pix só funciona em pagamento único (à vista); boleto+cartão em ambos.
    if mode == "payment":
        method_sets = [["card", "boleto", "pix"], ["card", "boleto"], ["card"]]
    else:
        method_sets = [["card", "boleto"], ["card"]]
    session = None
    for methods in method_sets:
        try:
            session = stripe.checkout.Session.create(**kwargs, payment_method_types=methods)
            break
        except stripe.error.InvalidRequestError:
            continue
    if session is None:
        raise HTTPException(500, "Falha ao criar sessão de pagamento")

    await db.payment_transactions.insert_one({
        "session_id": session.id, "user_id": req.user_id, "lookup_key": req.lookup_key,
        "amount": (price.unit_amount or 0) * req.quantity / 100.0, "currency": price.currency,
        "status": "initiated", "payment_status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"checkout_url": session.url, "session_id": session.id}


@api_router.get("/payments/status/{session_id}")
async def get_status(session_id: str):
    record = await db.payment_transactions.find_one({"session_id": session_id})
    if not record:
        raise HTTPException(404, "Transaction not found")
    if record.get("payment_status") != "paid":
        try:
            s = stripe.checkout.Session.retrieve(session_id)
            if s.payment_status == "paid" or s.status == "complete":
                await db.payment_transactions.update_one(
                    {"session_id": session_id, "payment_status": {"$ne": "paid"}},
                    {"$set": {"status": "completed", "payment_status": "paid",
                              "stripe_subscription_id": s.subscription,
                              "stripe_payment_intent_id": s.payment_intent,
                              "updated_at": datetime.now(timezone.utc).isoformat()}})
                if record.get("user_id") and record.get("lookup_key"):
                    await set_company_plan(record["user_id"], record["lookup_key"])
                record = await db.payment_transactions.find_one({"session_id": session_id})
        except stripe.error.StripeError:
            pass
    return {"session_id": record["session_id"], "status": record["status"],
            "payment_status": record["payment_status"]}


async def _handle_checkout_completed(obj, now):
    await db.payment_transactions.update_one(
        {"session_id": obj["id"], "payment_status": {"$ne": "paid"}},
        {"$set": {"status": "completed", "payment_status": obj.get("payment_status", "paid"),
                  "stripe_subscription_id": obj.get("subscription"),
                  "stripe_payment_intent_id": obj.get("payment_intent"), "updated_at": now}})
    meta = obj.get("metadata", {}) or {}
    if meta.get("user_id") and meta.get("lookup_key"):
        try:
            await set_company_plan(meta["user_id"], meta["lookup_key"])
        except Exception:
            logging.exception("set_company_plan failed for %s", meta.get("user_id"))


async def _handle_tx_status(session_id, now, **fields):
    await db.payment_transactions.update_one({"session_id": session_id},
        {"$set": {**fields, "updated_at": now}})


@api_router.post("/stripe/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        event = stripe.Webhook.construct_event(payload, sig, STRIPE_WEBHOOK_SECRET)
    except stripe.error.SignatureVerificationError:
        raise HTTPException(400, "Invalid signature")
    obj, t = event["data"]["object"], event["type"]
    now = datetime.now(timezone.utc).isoformat()
    if t == "checkout.session.completed":
        await _handle_checkout_completed(obj, now)
    elif t == "checkout.session.async_payment_succeeded":
        await _handle_tx_status(obj["id"], now, payment_status="paid")
    elif t == "checkout.session.async_payment_failed":
        await _handle_tx_status(obj["id"], now, status="failed", payment_status="failed")
    elif t == "checkout.session.expired":
        await _handle_tx_status(obj["id"], now, status="expired", payment_status="expired")
    elif t == "charge.refunded":
        await db.payment_transactions.update_one({"stripe_payment_intent_id": obj.get("payment_intent")},
            {"$set": {"status": "refunded", "payment_status": "refunded", "updated_at": now}})
    return {"status": "ok"}


# ================= STARTUP =================
async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({"email": admin_email, "password_hash": hash_password(admin_password),
                                   "name": "Administrador", "role": "admin", "auth_provider": "password",
                                   "created_at": datetime.now(timezone.utc)})
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email},
                                  {"$set": {"password_hash": hash_password(admin_password)}})


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.password_reset_tokens.create_index("expires_at", expireAfterSeconds=0)
    await db.login_attempts.create_index("identifier")
    await db.resumes.create_index("user_id", unique=True)
    await db.jobs.create_index("id", unique=True)
    await db.posts.create_index("id", unique=True)
    try:
        init_storage()
        logger.info("Object storage initialized")
    except Exception as e:
        logging.error(f"Storage init failed: {e}")
    await seed_admin()
    asyncio.create_task(_ponto_reminder_loop())


PONTO_REMINDER_HOUR = int(os.environ.get("PONTO_REMINDER_HOUR", "19"))  # hora local a partir da qual lembrar


async def check_forgot_clockout():
    """Lembra funcionários que registraram entrada hoje mas não bateram a saída (após a hora limite)."""
    tz = ZoneInfo("America/Sao_Paulo")
    now_local = datetime.now(tz)
    if now_local.hour < PONTO_REMINDER_HOUR:
        return
    today = now_local.date().isoformat()
    start_utc = now_local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc).isoformat()
    recs = await db.ponto_records.find({"timestamp": {"$gte": start_utc}}).sort("timestamp", 1).to_list(5000)
    last_by_emp = {}
    for r in recs:
        last_by_emp[r["employee_id"]] = r  # sorted asc -> last wins
    for emp_id, r in last_by_emp.items():
        if r.get("type") == "saida":
            continue  # já bateu saída
        already = await db.ponto_reminders.find_one({"employee_id": emp_id, "date": today})
        if already:
            continue
        await db.ponto_reminders.insert_one({"employee_id": emp_id, "date": today,
                                             "created_at": datetime.now(timezone.utc).isoformat()})
        await notify_user(emp_id, "ponto", "Não esqueça de bater a saída",
                          "Você registrou entrada hoje e ainda não bateu a saída. Registre seu ponto de saída.",
                          "/app", category="ponto")


async def _ponto_reminder_loop():
    while True:
        try:
            await check_forgot_clockout()
        except Exception:
            logging.exception("ponto reminder loop error")
        await asyncio.sleep(900)  # a cada 15 min


app.include_router(auth_router)
app.include_router(api_router)

_cors_origins = os.environ.get("CORS_ORIGINS", "*").strip()
if _cors_origins == "*":
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=".*",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in _cors_origins.split(",") if o.strip()],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
