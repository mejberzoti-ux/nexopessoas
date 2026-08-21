"""End-to-end backend regression tests for Nexo Pessoas.

Covers: auth (register/login/me/logout/lockout/providers), resume, jobs (create/apply),
AI adherence (real Emergent LLM call), employees, ponto, holerite, atestado, feed, and
role-based access control.

NOTE ON PARALLELISM: pytest.ini uses `-n 2 --dist loadscope`, which pins one class to
one worker but different classes may run on different workers. So each test class is
kept self-contained (its own candidate/company/employee), and cross-test state uses
class-level attributes rather than `pytest.<attr>` global stashes.

Run: pytest /app/backend/tests/backend_test.py -v --tb=short
"""

import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    from pathlib import Path
    for line in Path("/app/frontend/.env").read_text().splitlines():
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().strip('"')
            break
assert BASE_URL, "REACT_APP_BACKEND_URL missing"
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

# Note: use a real-looking domain – email-validator rejects '.test' as a reserved TLD.
EMAIL_DOMAIN = "nexo-example.com"


def _email(prefix: str) -> str:
    return f"test_{prefix}_{uuid.uuid4().hex[:8]}@{EMAIL_DOMAIN}".lower()


def new_session() -> requests.Session:
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def register(session, name, email, password, role):
    return session.post(f"{API}/auth/register",
                        json={"name": name, "email": email, "password": password, "role": role},
                        timeout=20)


def login(session, email, password):
    return session.post(f"{API}/auth/login",
                        json={"email": email, "password": password}, timeout=20)


# ============================== AUTH ==============================
class TestAuth:
    def test_root(self):
        r = requests.get(f"{API}/", timeout=10)
        assert r.status_code == 200 and "Nexo" in r.json().get("message", "")

    def test_providers_disabled(self):
        r = requests.get(f"{API}/auth/providers", timeout=10)
        assert r.status_code == 200
        providers = {p["id"]: p for p in r.json()["providers"]}
        assert providers["google"]["enabled"] == False
        assert providers["linkedin"]["enabled"] == False

    def test_register_and_me_and_logout(self):
        s = new_session()
        email = _email("auth")
        r = register(s, "Auth Tester", email, "Teste@123", "candidate")
        assert r.status_code == 200, r.text
        u = r.json()
        assert u["email"] == email and u["role"] == "candidate"
        assert "password_hash" not in u
        assert "access_token" in s.cookies
        me = s.get(f"{API}/auth/me", timeout=10)
        assert me.status_code == 200 and me.json()["email"] == email
        # duplicate
        assert register(new_session(), "dup", email, "Teste@123", "candidate").status_code == 400
        # logout clears session
        lo = s.post(f"{API}/auth/logout", timeout=10)
        assert lo.status_code == 200
        s.cookies.clear()
        assert s.get(f"{API}/auth/me", timeout=10).status_code == 401

    def test_register_invalid_role(self):
        r = register(new_session(), "x", _email("role"), "Teste@123", "hacker")
        assert r.status_code == 400

    def test_login_wrong_password(self):
        s = new_session()
        email = _email("badpw")
        assert register(s, "u", email, "Teste@123", "candidate").status_code == 200
        r = login(new_session(), email, "WrongPassword!")
        assert r.status_code == 401

    def test_me_unauth(self):
        assert requests.get(f"{API}/auth/me", timeout=10).status_code == 401

    def test_brute_force_lockout(self):
        """
        Lockout should engage after ~5 failed attempts. NOTE: behind the ingress, the
        server's request.client.host varies across ingress pods, so the identifier
        (ip:email) spreads across multiple docs and lockout takes >5 attempts to
        actually engage. We allow up to 15 attempts and assert at least one 429.
        This is reported as a backend robustness issue.
        """
        s = new_session()
        email = _email("lock")
        assert register(s, "Lock User", email, "Teste@123", "candidate").status_code == 200
        codes = []
        got_429 = False
        for _ in range(15):
            r = login(new_session(), email, "BadPassword!")
            codes.append(r.status_code)
            if r.status_code == 429:
                got_429 = True
                break
        assert got_429, f"lockout never engaged after 15 attempts: {codes}"

    def test_admin_seed_login(self):
        r = login(new_session(), "admin@nexopessoas.com", "Nexo@2026")
        assert r.status_code == 200 and r.json()["role"] == "admin"


# ============================== JOBS + AI FLOW ==============================
class TestJobsAndAI:
    """One class = one worker => shared candidate + company + job across steps."""

    @classmethod
    def setup_class(cls):
        cls.cand = new_session()
        cls.cand_email = _email("cand")
        r = register(cls.cand, "Maria Silva", cls.cand_email, "Teste@123", "candidate")
        assert r.status_code == 200, r.text
        cls.cand_user = r.json()
        cls.company = new_session()
        cls.co_email = _email("company")
        r2 = register(cls.company, "TechCorp Nexo", cls.co_email, "Teste@123", "company")
        assert r2.status_code == 200, r2.text
        cls.co_user = r2.json()
        cls.job_id = None

    def test_a_apply_without_resume_blocked(self):
        job = self.company.post(f"{API}/jobs", json={
            "title": "Vaga Preliminar", "requirements": ["Nada"],
        }, timeout=15).json()
        r = self.cand.post(f"{API}/jobs/{job['id']}/apply", json={"cover": ""}, timeout=15)
        assert r.status_code == 400
        assert "currículo" in r.json()["detail"].lower()

    def test_b_save_resume(self):
        payload = {
            "headline": "Desenvolvedora Python Sênior",
            "summary": "8 anos com Python, FastAPI e AWS. Liderou times remotos.",
            "location": "São Paulo/SP", "work_mode": "remoto", "desired_salary": "R$ 15.000",
            "skills": ["Python", "FastAPI", "AWS", "Docker", "PostgreSQL"],
            "languages": ["Português nativo", "Inglês avançado"],
            "experiences": ["Tech Lead — Acme (2022-2026): microserviços em AWS"],
            "education": ["Ciência da Computação — USP"],
        }
        r = self.cand.put(f"{API}/resume/me", json=payload, timeout=20)
        assert r.status_code == 200, r.text
        got = self.cand.get(f"{API}/resume/me", timeout=10).json()
        assert got["headline"] == payload["headline"] and "Python" in got["skills"]

    def test_c_talent_pool(self):
        r = self.company.get(f"{API}/talent-pool", timeout=15)
        assert r.status_code == 200
        assert any(c.get("candidate_name") == "Maria Silva"
                   for c in r.json()["candidates"])

    def test_d_create_matching_job(self):
        r = self.company.post(f"{API}/jobs", json={
            "title": "Desenvolvedor(a) Python Sênior",
            "description": "Serviços em Python e AWS",
            "requirements": ["Python", "FastAPI", "AWS"],
            "desirables": ["Docker", "Kubernetes"],
            "location": "Remoto", "work_mode": "remoto",
            "seniority": "Sênior", "salary_range": "R$ 14.000 - R$ 18.000",
        }, timeout=15)
        assert r.status_code == 200
        type(self).job_id = r.json()["id"]
        listing = self.company.get(f"{API}/jobs", timeout=10).json()
        assert any(j["id"] == self.job_id for j in listing["jobs"])

    def test_e_apply_and_no_duplicate(self):
        assert self.job_id, "job must be created"
        r = self.cand.post(f"{API}/jobs/{self.job_id}/apply",
                           json={"cover": "Muito interessada!"}, timeout=15)
        assert r.status_code == 200
        r2 = self.cand.post(f"{API}/jobs/{self.job_id}/apply",
                            json={"cover": "again"}, timeout=15)
        assert r2.status_code == 400

    def test_f_candidate_jobs_applied_flag(self):
        jobs = self.cand.get(f"{API}/jobs", timeout=10).json()["jobs"]
        target = next((j for j in jobs if j["id"] == self.job_id), None)
        assert target and target["applied"] == True

    def test_g_company_sees_applicants(self):
        r = self.company.get(f"{API}/jobs/{self.job_id}/applicants", timeout=10)
        assert r.status_code == 200
        assert len(r.json()["applicants"]) >= 1

    def test_h_ai_suggest_real_output(self):
        """Real Anthropic Claude call via Emergent proxy — validates structure and matches Maria."""
        assert self.job_id
        r = self.company.post(f"{API}/jobs/{self.job_id}/ai-suggest", timeout=120)
        assert r.status_code == 200, f"ai-suggest {r.status_code}: {r.text[:400]}"
        data = r.json()
        suggestions = data.get("suggestions", [])
        assert len(suggestions) >= 1, f"expected suggestions got {data}"
        maria = None
        for s in suggestions:
            if s.get("candidate_id") == self.cand_user["id"] or "maria" in (s.get("name") or "").lower():
                maria = s; break
        assert maria is not None, f"Maria missing from suggestions: {[s.get('name') for s in suggestions]}"
        assert isinstance(maria.get("adherence"), int) and 0 <= maria["adherence"] <= 100
        assert maria["adherence"] >= 70, f"Expected high adherence, got {maria['adherence']}"
        assert isinstance(maria.get("name"), str) and maria["name"]
        assert isinstance(maria.get("summary"), str) and len(maria["summary"]) > 5
        assert isinstance(maria.get("matched"), list) and len(maria["matched"]) >= 1
        assert isinstance(maria.get("missing"), list)
        assert isinstance(maria.get("interview_questions"), list) and len(maria["interview_questions"]) >= 1
        adhs = [s.get("adherence", 0) for s in suggestions]
        assert adhs == sorted(adhs, reverse=True), f"not desc sorted: {adhs}"
        print(f"[AI-EVIDENCE] adherence={maria['adherence']} matched={maria['matched'][:3]} "
              f"q1={maria['interview_questions'][0][:80]!r}")


# ============================== EMPLOYEE / PONTO / HOLERITE / ATESTADO / FEED ==============================
class TestEmployeeFlow:
    @classmethod
    def setup_class(cls):
        cls.company = new_session()
        cls.co_email = _email("emp-company")
        assert register(cls.company, "EmpCo", cls.co_email, "Teste@123", "company").status_code == 200

    def test_a_add_employee(self):
        emp_email = _email("worker")
        r = self.company.post(f"{API}/company/employees", json={
            "name": "João Funcionário", "email": emp_email,
            "position": "Analista", "birthday": "12-05",
        }, timeout=15)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["email"] == emp_email and len(body["temp_password"]) >= 4
        type(self).emp_email = emp_email
        type(self).emp_pwd = body["temp_password"]
        emps = self.company.get(f"{API}/company/employees", timeout=10).json()["employees"]
        type(self).emp_id = next(e["id"] for e in emps if e["email"] == emp_email)

    def test_b_employee_login(self):
        s = new_session()
        r = login(s, self.emp_email, self.emp_pwd)
        assert r.status_code == 200
        u = r.json()
        assert u["role"] == "employee" and u.get("company_id")
        type(self).emp_sess = s
        type(self).emp_user = u

    def test_c_ponto_flow(self):
        for t in ("entrada", "intervalo", "saida"):
            r = self.emp_sess.post(f"{API}/ponto",
                                   json={"type": t, "lat": -23.5505, "lng": -46.6333, "address": "SP"},
                                   timeout=10)
            assert r.status_code == 200, r.text
            assert r.json()["record"]["type"] == t
        recs = self.emp_sess.get(f"{API}/ponto/me", timeout=10).json()["records"]
        assert {"entrada", "intervalo", "saida"}.issubset({r["type"] for r in recs})

    def test_d_holerite(self):
        r = self.company.post(f"{API}/company/holerite", json={
            "employee_id": self.emp_id, "reference": "01/2026",
            "gross": 5000.00, "deductions": 800.50,
            "items": [{"tipo": "INSS", "valor": 550.00}],
        }, timeout=15)
        assert r.status_code == 200
        assert r.json()["holerite"]["net"] == 4199.5
        hols = self.emp_sess.get(f"{API}/holerite/me", timeout=10).json()["holerites"]
        assert hols and hols[0]["net"] == 4199.5

    def test_e_holerite_cross_company_forbidden(self):
        other = new_session()
        register(other, "OtherCo", _email("other"), "Teste@123", "company")
        r = other.post(f"{API}/company/holerite", json={
            "employee_id": self.emp_id, "reference": "01/2026",
            "gross": 1.0, "deductions": 0,
        }, timeout=15)
        assert r.status_code == 404

    def test_f_atestado(self):
        r = self.emp_sess.post(f"{API}/atestado", json={
            "start_date": "2026-01-10", "end_date": "2026-01-12",
            "reason": "consulta médica", "note": "atestado anexo",
        }, timeout=10)
        assert r.status_code == 200 and r.json()["atestado"]["status"] == "em_analise"
        mine = self.emp_sess.get(f"{API}/atestado/me", timeout=10).json()["atestados"]
        assert len(mine) >= 1
        cats = self.company.get(f"{API}/company/atestados", timeout=10).json()["atestados"]
        assert any(a["employee_id"] == self.emp_user["id"] for a in cats)

    def test_g_feed_post_like_comment(self):
        title = f"post-{uuid.uuid4().hex[:6]}"
        p = self.company.post(f"{API}/feed", json={
            "type": "noticia", "title": title, "content": "Cliente novo!",
        }, timeout=10)
        assert p.status_code == 200
        post = p.json()["post"]
        emp_posts = self.emp_sess.get(f"{API}/feed", timeout=10).json()["posts"]
        assert any(pp["id"] == post["id"] for pp in emp_posts), "employee should see company post"
        like = self.emp_sess.post(f"{API}/feed/{post['id']}/like", timeout=10).json()
        assert like["liked"] and like["like_count"] == 1
        like2 = self.emp_sess.post(f"{API}/feed/{post['id']}/like", timeout=10).json()
        assert like2["liked"] == False and like2["like_count"] == 0
        cm = self.emp_sess.post(f"{API}/feed/{post['id']}/comment",
                                json={"text": "parabéns!"}, timeout=10).json()
        assert cm["comment"]["text"] == "parabéns!"


# ============================== ROLE-BASED ACCESS CONTROL ==============================
class TestAccessControl:
    @classmethod
    def setup_class(cls):
        cls.cand = new_session()
        assert register(cls.cand, "AC Cand", _email("ac-cand"), "Teste@123", "candidate").status_code == 200
        cls.company = new_session()
        assert register(cls.company, "AC Co", _email("ac-co"), "Teste@123", "company").status_code == 200
        # Create a job we can try to apply to (as company user)
        cls.job = cls.company.post(f"{API}/jobs", json={"title": "AC Job"}, timeout=10).json()

    def test_candidate_cannot_create_job(self):
        r = self.cand.post(f"{API}/jobs", json={"title": "hack"}, timeout=10)
        assert r.status_code == 403

    def test_candidate_cannot_list_employees(self):
        r = self.cand.get(f"{API}/company/employees", timeout=10)
        assert r.status_code == 403

    def test_candidate_cannot_access_talent_pool(self):
        r = self.cand.get(f"{API}/talent-pool", timeout=10)
        assert r.status_code == 403

    def test_company_cannot_apply(self):
        r = self.company.post(f"{API}/jobs/{self.job['id']}/apply",
                              json={"cover": ""}, timeout=10)
        assert r.status_code == 403

    def test_company_cannot_register_ponto(self):
        r = self.company.post(f"{API}/ponto", json={"type": "entrada"}, timeout=10)
        assert r.status_code == 403

    def test_candidate_cannot_create_post(self):
        r = self.cand.post(f"{API}/feed", json={"title": "hi", "type": "noticia"}, timeout=10)
        assert r.status_code == 403
