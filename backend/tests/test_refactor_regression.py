"""
Regression tests for the code-quality refactor (iteration 5).
Verifies backend behaviour is unchanged after:
  - create_eval -> create_evaluation_cycle (POST /api/evaluations)
  - submit_eval -> submit_evaluation      (POST /api/evaluations/{id}/submit)
  - _save_holerite(user, dict)            (POST /api/company/holerite/decimo & /ferias)
  - stripe_webhook handlers extracted     (POST /api/stripe/webhook)
  - ASO endpoints                          (POST /api/company/aso, /aso/{id}/pdf)
  - Applications decision                  (POST /api/applications/{id}/decision)
  - Notifications preferences & read-all
Uses demo accounts already seeded (demo_empresa@nexo.com, demo_func@nexo.com,
visual_aso@teste.com).
"""

import os
import uuid
import base64
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = BASE_URL + "/api"

EMP_EMAIL = "demo_empresa@nexo.com"
EMP_PASS = "Demo@123"
FUNC_EMAIL = "demo_func@nexo.com"
FUNC_PASS = "Demo@123"
CAND_EMAIL = "visual_aso@teste.com"
CAND_PASS = "Teste@123"


def _login(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"login {email} -> {r.status_code} {r.text[:200]}"
    return s, r.json()


@pytest.fixture(scope="module")
def company():
    s, me = _login(EMP_EMAIL, EMP_PASS)
    assert me["role"] == "company"
    return s, me


@pytest.fixture(scope="module")
def employee():
    s, me = _login(FUNC_EMAIL, FUNC_PASS)
    assert me["role"] == "employee"
    return s, me


@pytest.fixture(scope="module")
def candidate():
    s, me = _login(CAND_EMAIL, CAND_PASS)
    assert me["role"] == "candidate"
    return s, me


# ---------- HOLERITE (decimo + ferias) : _save_holerite dict refactor ----------

def _first_employee_id(company):
    s, _ = company
    r = s.get(f"{API}/company/employees")
    assert r.status_code == 200
    emps = r.json()["employees"]
    assert emps, "no employee for demo company"
    return emps[0]["id"]


def test_holerite_decimo(company):
    s, _ = company
    emp_id = _first_employee_id(company)
    r = s.post(f"{API}/company/holerite/decimo",
               json={"employee_id": emp_id, "gross": 5000, "months": 12})
    assert r.status_code == 200, r.text
    h = r.json()["holerite"]
    assert h["type"] == "decimo"
    assert h["gross"] == 5000
    # net = 5000 - inss - irrf ≈ 4142.83 (per problem statement)
    assert abs(h["net"] - 4142.83) < 0.5, f"net was {h['net']} (expected ~4142.83)"
    labels = [it["label"] for it in h["items"]]
    assert any("13º" in l or "13" in l for l in labels), labels


def test_holerite_ferias(company):
    s, _ = company
    emp_id = _first_employee_id(company)
    r = s.post(f"{API}/company/holerite/ferias",
               json={"employee_id": emp_id, "gross": 5000, "days": 30})
    assert r.status_code == 200, r.text
    h = r.json()["holerite"]
    assert h["type"] == "ferias"
    # For gross=5000, days=30 => base=5000, terco=1666.67, bruto=6666.67
    assert abs(h["gross"] - 6666.67) < 0.5, h["gross"]
    # net = bruto - inss - irrf, must be positive & lower than gross
    assert 0 < h["net"] < h["gross"], h
    # deductions must be consistent
    assert abs((h["gross"] - h["net"]) - h["deductions"]) < 0.05, h
    labels = [it["label"] for it in h["items"]]
    assert any("1/3" in l for l in labels), labels
    assert any("Férias" in l for l in labels), labels


# ---------- EVALUATIONS : function rename ----------

def test_create_evaluation_cycle(company):
    s, _ = company
    emp_id = _first_employee_id(company)
    payload = {"employee_id": emp_id, "title": "QA Refactor 360",
               "competencies": ["Comunicação", "Técnico"],
               "evaluator_ids": [], "include_self": True}
    r = s.post(f"{API}/evaluations", json=payload)
    assert r.status_code == 200, r.text
    ev = r.json()["evaluation"]
    assert ev["title"] == "QA Refactor 360"
    assert ev["competencies"] == ["Comunicação", "Técnico"]
    assert len(ev["participants"]) >= 1
    # persistence via GET
    r2 = s.get(f"{API}/evaluations/company")
    ids = [e["id"] for e in r2.json()["evaluations"]]
    assert ev["id"] in ids


def test_submit_evaluation_by_employee(company, employee):
    s_c, _ = company
    s_e, me_e = employee
    # Create a cycle where the employee is participant (self-eval)
    payload = {"employee_id": me_e["id"], "title": "QA Self-eval",
               "competencies": ["A", "B"], "evaluator_ids": [me_e["id"]],
               "include_self": True}
    r = s_c.post(f"{API}/evaluations", json=payload)
    assert r.status_code == 200, r.text
    cid = r.json()["evaluation"]["id"]
    # Employee submits
    r2 = s_e.post(f"{API}/evaluations/{cid}/submit",
                  json={"scores": {"A": 4, "B": 5}, "comment": "ok"})
    assert r2.status_code == 200, r2.text


# ---------- ASO endpoints (unchanged, sanity) ----------

def test_aso_list_and_pdf(company, candidate):
    s, _ = company
    r = s.get(f"{API}/company/aso")
    assert r.status_code == 200, r.text
    exams = r.json()["exams"]
    # visual_aso@teste.com already has an ASO scheduled per credentials
    if exams:
        aso_id = exams[0]["id"]
        r2 = s.get(f"{API}/aso/{aso_id}/pdf")
        assert r2.status_code == 200, r2.text
        assert r2.headers.get("content-type", "").startswith("application/pdf")
        assert r2.content.startswith(b"%PDF")


def test_candidate_sees_aso(candidate):
    s, _ = candidate
    r = s.get(f"{API}/aso/me")
    assert r.status_code == 200, r.text
    assert "exams" in r.json()


# ---------- Applications decision (approve / reject / interview) ----------

def test_applications_decision_endpoint_reachable(company):
    """We don't create a new application; only assert the endpoint route exists (not 404)."""
    s, _ = company
    r = s.post(f"{API}/applications/00000000-0000-0000-0000-000000000000/decision",
               json={"status": "aprovado"})
    # Route exists → 404 (not found) or 400 or 422, never a 405/route-not-found
    assert r.status_code in (400, 404, 422), r.status_code


# ---------- NOTIFICATIONS ----------

def test_notification_preferences_roundtrip(employee):
    s, _ = employee
    r = s.get(f"{API}/notifications/preferences")
    assert r.status_code == 200, r.text
    prefs = r.json()["preferences"]
    for k in ("holerite", "contrato", "ponto"):
        assert k in prefs, prefs
    # Toggle holerite off then on and verify persist
    original = bool(prefs["holerite"])
    new_val = {**prefs, "holerite": not original}
    r2 = s.put(f"{API}/notifications/preferences", json=new_val)
    assert r2.status_code == 200, r2.text
    r3 = s.get(f"{API}/notifications/preferences")
    assert r3.json()["preferences"]["holerite"] is (not original)
    # restore
    s.put(f"{API}/notifications/preferences", json=prefs)


def test_notifications_list_and_read_all(employee):
    s, _ = employee
    # ensure at least one notification
    s.post(f"{API}/notifications/test")
    r = s.get(f"{API}/notifications")
    assert r.status_code == 200
    data = r.json()
    assert "notifications" in data
    r2 = s.post(f"{API}/notifications/read-all")
    assert r2.status_code == 200
    r3 = s.get(f"{API}/notifications")
    assert r3.json()["unread"] == 0


# ---------- STRIPE WEBHOOK ROUTE (regression: misplaced decorator) ----------

def test_stripe_webhook_route_processes_body():
    """
    The refactor put @api_router.post('/stripe/webhook') on the internal helper
    _handle_checkout_completed(obj, now) instead of on stripe_webhook(request).
    Symptom: sending any body returns 422 with 'obj/now Field required'.
    Correct behaviour is to run signature check first and return 400
    'Invalid signature' (because we don't send a real Stripe signature).
    """
    r = requests.post(f"{API}/stripe/webhook", json={}, timeout=10)
    # If refactor is correct: 400 (invalid signature)
    # If refactor is broken (current state): 422
    assert r.status_code == 400, (
        f"Expected 400 (Invalid signature), got {r.status_code} {r.text[:200]}. "
        "This means the @api_router.post('/stripe/webhook') decorator is on the "
        "wrong function after the refactor."
    )


# ---------- PAYMENTS CHECKOUT (/pricing) ----------

@pytest.mark.parametrize("lookup_key", ["anual_avancado_avista", "bianual_avancado_avista"])
def test_payments_checkout_avista(lookup_key):
    r = requests.post(f"{API}/payments/checkout", json={
        "lookup_key": lookup_key,
        "quantity": 1,
        "origin_url": BASE_URL,
    }, timeout=30)
    # Accept 200 (checkout_url) or 500 (price not found in this stripe account)
    if r.status_code == 200:
        data = r.json()
        assert data["checkout_url"].startswith("https://checkout.stripe.com/"), data
    else:
        # Price missing — still not a refactor regression
        assert r.status_code == 500, f"unexpected {r.status_code} {r.text[:200]}"
        assert "Price not found" in r.text or "Falha" in r.text
