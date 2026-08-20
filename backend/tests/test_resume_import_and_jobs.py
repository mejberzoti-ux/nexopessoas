"""Backend tests for:
- Company jobs: forbidden 'a combinar', salary_min<=0, valid fixo, valid faixa, faixa max<min.
- Resume PDF import: valid PDF -> extractedData; invalid PDF -> 400; oversize -> 400; confirm -> save.
- LinkedIn OAuth pending: /config -> enabled:false; /url -> 400 (no creds).

Run: pytest /app/backend/tests/test_resume_import_and_jobs.py -v --tb=short
"""

import base64
import io
import os
import uuid
from pathlib import Path

import pytest
import requests
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    for line in Path("/app/frontend/.env").read_text().splitlines():
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().strip('"')
            break
assert BASE_URL, "REACT_APP_BACKEND_URL missing"
API = f"{BASE_URL.rstrip('/')}/api"

EMAIL_DOMAIN = "nexo-example.com"
COMPANY_DEMO = ("demo_empresa@nexo.com", "Demo@123")


def _mk_session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(s, email, pw):
    return s.post(f"{API}/auth/login", json={"email": email, "password": pw}, timeout=20)


def _register(s, name, email, pw, role):
    return s.post(f"{API}/auth/register",
                  json={"name": name, "email": email, "password": pw, "role": role},
                  timeout=20)


def _make_resume_pdf() -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setFont("Helvetica", 12)
    y = 750
    lines = [
        "Curriculum Vitae",
        "Nome: Ana Ferreira Silva",
        "Email: ana.silva@example.com",
        "Telefone: (11) 98888-7777",
        "Cargo: Desenvolvedora Python Senior",
        "Localizacao: Sao Paulo, SP",
        "Modelo de trabalho: remoto",
        "",
        "Resumo:",
        "Engenheira de software com 8 anos de experiencia em backend Python,",
        "APIs REST com FastAPI, bancos relacionais e NoSQL, e cloud AWS.",
        "",
        "Habilidades: Python, FastAPI, Django, PostgreSQL, MongoDB, AWS,",
        "Docker, Kubernetes, Git, CI/CD, TDD",
        "",
        "Idiomas: Portugues (nativo), Ingles (fluente), Espanhol (intermediario)",
        "",
        "Experiencia profissional:",
        "Desenvolvedora Senior - Tech Corp (2022 - Atual): APIs em Python.",
        "Desenvolvedora Pleno - Startup XYZ (2019 - 2022): backend e infra.",
        "Desenvolvedora Junior - Consultoria ABC (2017 - 2019): sistemas web.",
        "",
        "Formacao:",
        "Bacharelado em Ciencia da Computacao - USP (2013 - 2017)",
        "Pos-graduacao em Engenharia de Software - PUC (2018 - 2019)",
    ]
    for line in lines:
        c.drawString(50, y, line)
        y -= 18
    c.showPage()
    c.save()
    return buf.getvalue()


# ---------- shared fixtures (module-scoped: one candidate + one company session) ----------
@pytest.fixture(scope="module")
def company_session():
    s = _mk_session()
    r = _login(s, *COMPANY_DEMO)
    if r.status_code != 200:
        pytest.skip(f"demo_empresa login failed: {r.status_code} {r.text[:120]}")
    return s


@pytest.fixture(scope="module")
def candidate_session():
    s = _mk_session()
    email = f"cand_{uuid.uuid4().hex[:8]}@{EMAIL_DOMAIN}"
    r = _register(s, "QA Candidate", email, "Teste@123", "candidate")
    assert r.status_code in (200, 201), f"register failed: {r.status_code} {r.text[:200]}"
    r2 = _login(s, email, "Teste@123")
    assert r2.status_code == 200, r2.text
    return s


# ================================ JOBS: salary rule ================================
class TestJobSalaryRule:
    def _base(self, **overrides):
        d = {"title": "QA Vaga " + uuid.uuid4().hex[:6],
             "description": "Trabalhar em APIs Python.",
             "requirements": ["Python"], "desirables": [], "location": "SP",
             "work_mode": "remoto", "seniority": "pleno",
             "salary_type": "fixo", "salary_min": 8000, "salary_max": None,
             "show_salary_publicly": True, "department_id": ""}
        d.update(overrides)
        return d

    def test_description_contains_a_combinar_returns_400(self, company_session):
        r = company_session.post(f"{API}/jobs",
                                 json=self._base(description="Salário a combinar conforme experiência."),
                                 timeout=20)
        assert r.status_code == 400, r.text
        assert "combinar" in r.json().get("detail", "").lower()

    def test_salary_min_zero_returns_400(self, company_session):
        r = company_session.post(f"{API}/jobs", json=self._base(salary_min=0), timeout=20)
        assert r.status_code == 400, r.text
        assert "salário" in r.json().get("detail", "").lower() or "combinar" in r.json().get("detail", "").lower()

    def test_salary_min_negative_returns_400(self, company_session):
        r = company_session.post(f"{API}/jobs", json=self._base(salary_min=-100), timeout=20)
        assert r.status_code == 400, r.text

    def test_valid_fixo_returns_200(self, company_session):
        payload = self._base(title="QA Fixo " + uuid.uuid4().hex[:6],
                             salary_type="fixo", salary_min=9500)
        r = company_session.post(f"{API}/jobs", json=payload, timeout=20)
        # plan may cap jobs; 402 means limit reached, still means server accepted validation.
        if r.status_code == 402:
            pytest.skip("plan job limit reached: " + r.text)
        assert r.status_code == 200, r.text
        job = r.json()
        assert job["salary_type"] == "fixo"
        assert job["salary_min"] == 9500
        assert job["salary_max"] in (None, 0)
        assert "R$" in job.get("salary_range", "")
        # GET to verify persistence
        g = company_session.get(f"{API}/jobs/{job['id']}", timeout=15)
        assert g.status_code == 200
        assert g.json()["id"] == job["id"]

    def test_valid_faixa_returns_200(self, company_session):
        payload = self._base(title="QA Faixa " + uuid.uuid4().hex[:6],
                             salary_type="faixa", salary_min=8000, salary_max=12000)
        r = company_session.post(f"{API}/jobs", json=payload, timeout=20)
        if r.status_code == 402:
            pytest.skip("plan job limit reached: " + r.text)
        assert r.status_code == 200, r.text
        job = r.json()
        assert job["salary_type"] == "faixa"
        assert job["salary_min"] == 8000
        assert job["salary_max"] == 12000

    def test_faixa_max_less_than_min_returns_400(self, company_session):
        r = company_session.post(f"{API}/jobs",
                                 json=self._base(salary_type="faixa", salary_min=8000, salary_max=5000),
                                 timeout=20)
        assert r.status_code == 400, r.text
        assert "faixa" in r.json().get("detail", "").lower() or "máximo" in r.json().get("detail", "").lower()


# ================================ RESUME PDF IMPORT ================================
class TestResumeImport:
    def test_valid_pdf_returns_extracted_data(self, candidate_session):
        pdf_bytes = _make_resume_pdf()
        b64 = base64.b64encode(pdf_bytes).decode()
        r = candidate_session.post(f"{API}/resume/import-pdf",
                                   json={"file_base64": b64, "filename": "cv.pdf", "source": "pdf"},
                                   timeout=90)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j.get("needsReview") is True
        assert j.get("importId")
        ed = j.get("extractedData") or {}
        # AI should return SOMETHING useful for the primary fields.
        assert isinstance(ed, dict)
        text_ed = str(ed).lower()
        assert ("ana" in text_ed) or ("silva" in text_ed) or ("ferreira" in text_ed), \
            f"AI extracted data doesn't mention the candidate name: {ed}"
        assert isinstance(ed.get("skills", []), list)
        # save id + payload for confirm test
        TestResumeImport._import_id = j["importId"]
        TestResumeImport._extracted = ed

    def test_confirm_import_persists_resume(self, candidate_session):
        import_id = getattr(TestResumeImport, "_import_id", None)
        ed = getattr(TestResumeImport, "_extracted", None)
        if not import_id or ed is None:
            pytest.skip("previous import test did not succeed")
        # build ResumeInput payload from extracted data
        payload = {
            "headline": ed.get("headline", "") or "Desenvolvedora Python",
            "summary": ed.get("summary", "") or "Resumo",
            "location": ed.get("location", "") or "SP",
            "work_mode": ed.get("work_mode", "") or "remoto",
            "desired_salary": "",
            "skills": ed.get("skills", []) or ["Python"],
            "languages": ed.get("languages", []) or ["Portugues"],
            "experiences": ed.get("experiences", []) or ["Dev — Corp (2022-atual)"],
            "education": ed.get("education", []) or ["CC — USP"],
        }
        r = candidate_session.post(f"{API}/resume/import/{import_id}/confirm",
                                   json=payload, timeout=30)
        assert r.status_code == 200, r.text
        assert "resume" in r.json()
        # verify persistence
        g = candidate_session.get(f"{API}/resume/me", timeout=15)
        assert g.status_code == 200
        got = g.json()
        assert got.get("headline") == payload["headline"]
        assert isinstance(got.get("skills"), list) and len(got["skills"]) > 0

    def test_non_pdf_returns_400(self, candidate_session):
        # non-PDF bytes: a plain text > 500 bytes so it passes the size gate but fails the %PDF header check
        bogus = base64.b64encode(b"NOT A PDF " * 100).decode()
        r = candidate_session.post(f"{API}/resume/import-pdf",
                                   json={"file_base64": bogus, "filename": "fake.pdf", "source": "pdf"},
                                   timeout=20)
        assert r.status_code == 400, r.text
        assert "pdf" in r.json().get("detail", "").lower()

    def test_too_small_returns_400(self, candidate_session):
        tiny = base64.b64encode(b"%PDF-1.4 hi").decode()
        r = candidate_session.post(f"{API}/resume/import-pdf",
                                   json={"file_base64": tiny, "filename": "tiny.pdf", "source": "pdf"},
                                   timeout=20)
        assert r.status_code == 400, r.text

    def test_oversize_returns_400(self, candidate_session):
        big = base64.b64encode(b"%PDF-1.4" + b"A" * (5 * 1024 * 1024 + 10)).decode()
        r = candidate_session.post(f"{API}/resume/import-pdf",
                                   json={"file_base64": big, "filename": "big.pdf", "source": "pdf"},
                                   timeout=30)
        assert r.status_code == 400, r.text
        assert "grande" in r.json().get("detail", "").lower() or "5mb" in r.json().get("detail", "").lower()


# ================================ LINKEDIN OAUTH (pending) ================================
class TestLinkedInPending:
    def test_config_disabled(self):
        r = requests.get(f"{API}/auth/linkedin/config", timeout=10)
        assert r.status_code == 200, r.text
        assert r.json().get("enabled") is False

    def test_url_requires_credentials(self, candidate_session):
        r = candidate_session.get(f"{API}/auth/linkedin/url", timeout=10)
        assert r.status_code == 400, r.text
        detail = r.json().get("detail", "").lower()
        assert "linkedin" in detail
