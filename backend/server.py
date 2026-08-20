from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, Request, Response, HTTPException, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
import os
import re
import json
import logging
import uuid
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import secrets
import stripe

# ---- Config ----
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or "sk_test_emergent"
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "")
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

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


# ================= AI HELPER =================
async def ai_json(system: str, prompt: str, model=("anthropic", "claude-sonnet-4-6")):
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=str(uuid.uuid4()),
                   system_message=system).with_model(*model)
    resp = await chat.send_message(UserMessage(text=prompt))
    text = resp if isinstance(resp, str) else getattr(resp, "text", str(resp))
    text = text.strip()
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


@api_router.get("/talent-pool")
async def talent_pool(user: dict = Depends(require_role("company", "admin"))):
    pool = await db.resumes.find({}, {"_id": 0}).to_list(200)
    return {"candidates": pool}


# ================= JOBS =================
class JobInput(BaseModel):
    title: str
    description: str = ""
    requirements: List[str] = []
    desirables: List[str] = []
    location: str = ""
    work_mode: str = ""
    seniority: str = ""
    salary_range: str = ""


@api_router.post("/jobs")
async def create_job(data: JobInput, user: dict = Depends(require_role("company"))):
    doc = data.model_dump()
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
        applied = await db.applications.find({"candidate_id": user["id"]}, {"_id": 0, "job_id": 1}).to_list(500)
        applied_ids = {a["job_id"] for a in applied}
        for j in jobs:
            j["applied"] = j["id"] in applied_ids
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


# ---- AI adherence: suggest candidates from talent pool ----
@api_router.post("/jobs/{job_id}/ai-suggest")
async def ai_suggest(job_id: str, user: dict = Depends(require_role("company", "admin"))):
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
    birthday: str = ""  # MM-DD or YYYY-MM-DD


@api_router.post("/company/employees")
async def add_employee(data: EmployeeInput, user: dict = Depends(require_role("company"))):
    email = data.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "E-mail já cadastrado")
    pwd = data.password or secrets.token_urlsafe(6)
    doc = {"email": email, "password_hash": hash_password(pwd), "name": data.name,
           "role": "employee", "company_id": user["id"], "company_name": user["name"],
           "position": data.position, "birthday": data.birthday, "auth_provider": "password",
           "created_at": datetime.now(timezone.utc)}
    await db.users.insert_one(doc)
    return {"message": "Funcionário adicionado", "email": email, "temp_password": pwd}


@api_router.get("/company/employees")
async def list_employees(user: dict = Depends(require_role("company"))):
    emps = await db.users.find({"role": "employee", "company_id": user["id"]}).to_list(500)
    out = []
    for e in emps:
        out.append({"id": str(e["_id"]), "name": e.get("name"), "email": e.get("email"),
                    "position": e.get("position", ""), "birthday": e.get("birthday", "")})
    return {"employees": out}


# ================= PONTO (employee) =================
class PontoInput(BaseModel):
    type: str  # entrada | saida | intervalo
    lat: Optional[float] = None
    lng: Optional[float] = None
    address: str = ""


@api_router.post("/ponto")
async def register_ponto(data: PontoInput, user: dict = Depends(require_role("employee"))):
    doc = {"id": str(uuid.uuid4()), "employee_id": user["id"], "employee_name": user["name"],
           "company_id": user.get("company_id"), "type": data.type,
           "lat": data.lat, "lng": data.lng, "address": data.address,
           "timestamp": datetime.now(timezone.utc).isoformat()}
    await db.ponto_records.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Ponto registrado", "record": doc}


@api_router.get("/ponto/me")
async def my_ponto(user: dict = Depends(require_role("employee"))):
    recs = await db.ponto_records.find({"employee_id": user["id"]}, {"_id": 0}).sort("timestamp", -1).to_list(200)
    return {"records": recs}


# ================= HOLERITE =================
class HoleriteInput(BaseModel):
    employee_id: str
    reference: str  # ex: "06/2026"
    gross: float
    deductions: float = 0
    items: List[dict] = []


@api_router.post("/company/holerite")
async def create_holerite(data: HoleriteInput, user: dict = Depends(require_role("company"))):
    emp = await db.users.find_one({"_id": ObjectId(data.employee_id), "company_id": user["id"]})
    if not emp:
        raise HTTPException(404, "Funcionário não encontrado")
    net = round(data.gross - data.deductions, 2)
    doc = {"id": str(uuid.uuid4()), "employee_id": data.employee_id, "company_id": user["id"],
           "reference": data.reference, "gross": data.gross, "deductions": data.deductions,
           "net": net, "items": data.items, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.holerites.insert_one(dict(doc))
    doc.pop("_id", None)
    return {"message": "Holerite gerado", "holerite": doc}


@api_router.get("/holerite/me")
async def my_holerites(user: dict = Depends(require_role("employee"))):
    recs = await db.holerites.find({"employee_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"holerites": recs}


# ================= ATESTADO =================
class AtestadoInput(BaseModel):
    start_date: str
    end_date: str
    reason: str = ""
    note: str = ""
    image_url: str = ""


@api_router.post("/atestado")
async def submit_atestado(data: AtestadoInput, user: dict = Depends(require_role("employee"))):
    doc = {"id": str(uuid.uuid4()), "employee_id": user["id"], "employee_name": user["name"],
           "company_id": user.get("company_id"), "start_date": data.start_date, "end_date": data.end_date,
           "reason": data.reason, "note": data.note, "image_url": data.image_url,
           "status": "em_analise", "created_at": datetime.now(timezone.utc).isoformat()}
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
    kwargs = dict(
        line_items=[{"price": price.id, "quantity": req.quantity}],
        mode="subscription" if price.recurring else "payment",
        success_url=f"{req.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{req.origin_url}/payment/cancel",
        metadata={"user_id": req.user_id or "", "lookup_key": req.lookup_key},
    )
    try:
        session = stripe.checkout.Session.create(**kwargs, payment_method_types=["card", "boleto"])
    except stripe.error.InvalidRequestError:
        session = stripe.checkout.Session.create(**kwargs, payment_method_types=["card"])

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
                record = await db.payment_transactions.find_one({"session_id": session_id})
        except stripe.error.StripeError:
            pass
    return {"session_id": record["session_id"], "status": record["status"],
            "payment_status": record["payment_status"]}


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
        await db.payment_transactions.update_one(
            {"session_id": obj["id"], "payment_status": {"$ne": "paid"}},
            {"$set": {"status": "completed", "payment_status": obj.get("payment_status", "paid"),
                      "stripe_subscription_id": obj.get("subscription"),
                      "stripe_payment_intent_id": obj.get("payment_intent"), "updated_at": now}})
    elif t == "checkout.session.async_payment_succeeded":
        await db.payment_transactions.update_one({"session_id": obj["id"]},
            {"$set": {"payment_status": "paid", "updated_at": now}})
    elif t == "checkout.session.async_payment_failed":
        await db.payment_transactions.update_one({"session_id": obj["id"]},
            {"$set": {"status": "failed", "payment_status": "failed", "updated_at": now}})
    elif t == "checkout.session.expired":
        await db.payment_transactions.update_one({"session_id": obj["id"]},
            {"$set": {"status": "expired", "payment_status": "expired", "updated_at": now}})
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
    await seed_admin()


app.include_router(auth_router)
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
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
