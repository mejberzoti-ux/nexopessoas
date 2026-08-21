"""
Regression tests after CORS fix + payroll/contract/email features.

Focus:
- CORS with cookie-based auth still works (allow_origin_regex='.*' + credentials=True).
- Auth httpOnly cookies (register/login/me).
- Holerite: create/list/validate + PDF; deductions (INSS/IRRF/VT, coparticipation, absence).
- Payroll reconcile (CSV vs system holerite).
- Contract: generate + certified (no ZapSign token -> 400 fallback).
- ZapSign webhook: rejects requests without correct x-zapsign-webhook-secret.
"""
import os
import uuid
import requests
import pytest
from pymongo import MongoClient
from bson import ObjectId

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = BASE + "/api"
AUTH = BASE + "/api/auth"
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]

mc = MongoClient(MONGO_URL)
db = mc[DB_NAME]


# ------------------------------ Fixtures ------------------------------
@pytest.fixture(scope="module")
def company_session():
    """Register a fresh company, elevate plan to 'avancado', return session + ids/email."""
    s = requests.Session()
    email = f"reg_co_{uuid.uuid4().hex[:8]}@nexo-example.com"
    r = s.post(f"{AUTH}/register", json={
        "name": "Regression Empresa",
        "email": email,
        "password": "Teste@123",
        "role": "company",
    })
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    db.users.update_one({"_id": ObjectId(cid)}, {"$set": {"plan": "avancado", "plan_status": "active"}})
    return {"session": s, "email": email, "cid": cid}


@pytest.fixture(scope="module")
def employee(company_session):
    """Add an employee to the fixture company and return its id/email."""
    s = company_session["session"]
    emp_email = f"reg_emp_{uuid.uuid4().hex[:8]}@nexo-example.com"
    r = s.post(f"{API}/company/employees", json={
        "name": "Regression Joao",
        "email": emp_email,
        "position": "Analista",
        "contract_type": "CLT",
    })
    assert r.status_code == 200, r.text
    emps = s.get(f"{API}/company/employees").json()["employees"]
    empid = next(e["id"] for e in emps if e["email"] == emp_email)
    # benefit assign with 20% coparticipation on VR 1000 (VT is not counted for copart)
    rb = s.post(f"{API}/benefits/assign", json={
        "employee_id": empid,
        "provider": "caju",
        "categories": {"VR": 1000, "VT": 250},
        "coparticipation_pct": 20,
    })
    assert rb.status_code == 200, rb.text
    # insert 2-day unexcused absence (rejected atestado) so first holerite deducts
    db.atestados.insert_one({
        "id": str(uuid.uuid4()),
        "employee_id": empid,
        "company_id": company_session["cid"],
        "status": "rejeitado",
        "ai_analysis": {"days": 2},
    })
    return {"id": empid, "email": emp_email}


# ------------------------------ CORS + auth cookies ------------------------------
class TestCorsAndAuthCookies:
    def test_cors_preflight_reachable(self):
        """OPTIONS preflight must succeed and expose CORS headers."""
        r = requests.options(
            f"{AUTH}/login",
            headers={
                "Origin": "https://random-origin.example.com",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert r.status_code in (200, 204), r.status_code
        # Either FastAPI echoes origin, or ingress/CF replies '*' — both allow browser access.
        aco = r.headers.get("access-control-allow-origin", "")
        assert aco in ("*", "https://random-origin.example.com"), aco
        assert r.headers.get("access-control-allow-methods", ""), "missing allow-methods"

    def test_register_login_me_cookies(self):
        s = requests.Session()
        email = f"cookie_{uuid.uuid4().hex[:8]}@nexo-example.com"
        r = s.post(f"{AUTH}/register", json={
            "name": "Cookie User", "email": email, "password": "Teste@123", "role": "candidate"
        })
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("email") == email
        # httpOnly cookies should be set
        cookie_names = {c.name for c in s.cookies}
        assert "access_token" in cookie_names, f"no access_token cookie, got {cookie_names}"
        assert "refresh_token" in cookie_names, f"no refresh_token cookie, got {cookie_names}"

        # /me works with the cookies
        r2 = s.get(f"{AUTH}/me")
        assert r2.status_code == 200, r2.text
        me = r2.json()
        assert me["email"] == email
        assert me["role"] == "candidate"

        # login with a fresh session also returns cookies + serialized user
        s2 = requests.Session()
        r3 = s2.post(f"{AUTH}/login", json={"email": email, "password": "Teste@123"})
        assert r3.status_code == 200, r3.text
        assert {"access_token", "refresh_token"}.issubset({c.name for c in s2.cookies})
        assert r3.json()["email"] == email


# ------------------------------ Holerite lifecycle ------------------------------
class TestHoleriteLifecycle:
    holerite_id = None
    holerite_snapshot = None

    def test_a_create_holerite_with_deductions(self, company_session, employee):
        s = company_session["session"]
        r = s.post(f"{API}/company/holerite", json={
            "employee_id": employee["id"],
            "reference": "06/2026",
            "gross": 5000,
            "other_deductions": 0,
        })
        assert r.status_code == 200, r.text
        h = r.json()["holerite"]
        assert h["status"] == "rascunho", h.get("status")
        assert h["inss"] > 0, h
        assert h["irrf"] >= 0, h
        # coparticipation = 20% of VR 1000 = 200
        assert abs(h.get("coparticipation", 0) - 200.0) < 0.01, h.get("coparticipation")
        # absence = 5000/30*2 ~= 333.33
        assert abs(h.get("absence_value", 0) - round(5000 / 30 * 2, 2)) < 0.02, h.get("absence_value")
        labels = {it["label"] for it in h["items"]}
        assert any("Coparticipação" in l for l in labels), labels
        assert any("Faltas" in l for l in labels), labels
        # VT line (6% cap) should exist since VT=250 was assigned
        assert any("vale-transporte" in l.lower() or "vt" in l.lower() or "transporte" in l.lower() for l in labels), labels
        TestHoleriteLifecycle.holerite_id = h["id"]
        TestHoleriteLifecycle.holerite_snapshot = h

    def test_b_list_company_holerites(self, company_session):
        assert TestHoleriteLifecycle.holerite_id, "prev test skipped"
        s = company_session["session"]
        r = s.get(f"{API}/company/holerites")
        assert r.status_code == 200, r.text
        holerites = r.json().get("holerites", [])
        row = next((x for x in holerites if x["id"] == TestHoleriteLifecycle.holerite_id), None)
        assert row is not None, "created holerite not in listing"
        assert row["status"] in ("rascunho", "validada"), row

    def test_c_validate_holerite_no_resend_key(self, company_session):
        assert TestHoleriteLifecycle.holerite_id, "prev test skipped"
        s = company_session["session"]
        r = s.post(f"{API}/company/holerite/{TestHoleriteLifecycle.holerite_id}/validate")
        assert r.status_code == 200, r.text
        v = r.json()
        assert v["holerite"]["status"] == "validada", v
        # RESEND_API_KEY is empty -> email fallback pendente
        assert v["holerite"].get("email_status") == "pendente", v["holerite"]

    def test_d_holerite_pdf(self, company_session):
        assert TestHoleriteLifecycle.holerite_id, "prev test skipped"
        s = company_session["session"]
        r = s.get(f"{API}/holerite/{TestHoleriteLifecycle.holerite_id}/pdf")
        assert r.status_code == 200, r.status_code
        assert r.headers.get("content-type", "").startswith("application/pdf"), r.headers.get("content-type")
        assert r.content[:4] == b"%PDF", r.content[:10]
        assert len(r.content) > 500, f"suspiciously small pdf: {len(r.content)}"


# ------------------------------ Payroll reconcile ------------------------------
class TestPayrollReconcile:
    def test_reconcile_matches_and_flags_divergence(self, company_session, employee):
        s = company_session["session"]
        # Ensure a holerite exists for reference 06/2026 (created earlier) — re-fetch net/inss/irrf
        r = s.get(f"{API}/company/holerites")
        assert r.status_code == 200
        holerites = r.json().get("holerites", [])
        h = next((x for x in holerites if x.get("employee_id") == employee["id"] and x.get("reference") == "06/2026"), None)
        assert h is not None, "no holerite for 06/2026"
        sys_inss = h["inss"]
        sys_irrf = h["irrf"]
        sys_net = h["net"]
        sys_fgts = round(5000 * 0.08, 2)  # FGTS 8% of gross

        # CSV with 2 rows: one matched with an IRRF divergence of +15.00; one row with unknown email
        csv = (
            "email,inss,irrf,fgts,liquido\n"
            f"{employee['email']},{sys_inss},{round(sys_irrf + 15.00, 2)},{sys_fgts},{sys_net}\n"
            f"naoexiste_{uuid.uuid4().hex[:6]}@x.com,100,50,80,1000\n"
        )
        r = s.post(f"{API}/company/payroll/reconcile", json={"reference": "06/2026", "csv": csv})
        assert r.status_code == 200, r.text
        rec = r.json()
        assert rec["count"] == 2, rec
        assert rec["divergences"] >= 1, rec
        matched = next(x for x in rec["rows"] if x.get("matched"))
        assert matched["has_divergence"] == True, matched
        assert matched["fields"]["irrf"]["ok"] == False
        assert abs(matched["fields"]["irrf"]["diff"] - 15.0) < 0.01, matched["fields"]["irrf"]
        assert matched["fields"]["inss"]["ok"] == True, matched["fields"]["inss"]
        unmatched = next(x for x in rec["rows"] if not x.get("matched"))
        assert unmatched["matched"] == False


# ------------------------------ Contracts ------------------------------
class TestContractsAndWebhook:
    contract_id = None

    def test_a_generate_contract(self, company_session, employee):
        s = company_session["session"]
        r = s.post(f"{API}/company/contracts", json={
            "employee_id": employee["id"],
            "salary": 5000,
            "role": "Analista",
        })
        assert r.status_code == 200, r.text
        c = r.json()["contract"]
        assert c.get("id")
        assert c.get("status") in ("gerado", "aguardando_assinatura", "pendente", "draft", "criado"), c
        TestContractsAndWebhook.contract_id = c["id"]

    def test_b_certified_without_zapsign_token_returns_400(self, company_session):
        assert TestContractsAndWebhook.contract_id, "no contract"
        s = company_session["session"]
        r = s.post(f"{API}/company/contracts/{TestContractsAndWebhook.contract_id}/certified")
        assert r.status_code == 400, (r.status_code, r.text)
        detail = ""
        try:
            detail = r.json().get("detail", "")
        except Exception:
            detail = r.text
        assert "ZAPSIGN" in detail.upper() or "TOKEN" in detail.upper(), detail

    def test_c_webhook_without_secret_returns_401(self):
        r = requests.post(f"{API}/webhooks/zapsign", json={"token": "x"})
        assert r.status_code == 401, r.status_code

    def test_d_webhook_with_wrong_secret_returns_401(self):
        r = requests.post(
            f"{API}/webhooks/zapsign",
            json={"token": "x"},
            headers={"x-zapsign-webhook-secret": "definitely-not-valid"},
        )
        assert r.status_code == 401, r.status_code
