import os, sys, uuid, requests
from pymongo import MongoClient
from bson import ObjectId

BASE = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001")
API = BASE.rstrip("/") + "/api"
AUTH = BASE.rstrip("/") + "/api/auth"
mc = MongoClient(os.environ["MONGO_URL"])
db = mc[os.environ["DB_NAME"]]

def main():
    s = requests.Session()
    email = f"empresa_{uuid.uuid4().hex[:6]}@teste.com"
    r = s.post(f"{AUTH}/register", json={"name": "Empresa Teste", "email": email, "password": "Teste@123", "role": "company"})
    assert r.status_code == 200, r.text
    company = r.json(); cid = company["id"]
    print("company", cid)
    # set plan avancado directly
    db.users.update_one({"_id": ObjectId(cid)}, {"$set": {"plan": "avancado", "plan_status": "active"}})

    # add employee
    emp_email = f"joao_{uuid.uuid4().hex[:6]}@t.com"
    r = s.post(f"{API}/company/employees", json={"name": "Joao Silva", "email": emp_email, "position": "Analista", "contract_type": "CLT"})
    assert r.status_code == 200, r.text
    r = s.get(f"{API}/company/employees")
    empid = next(e["id"] for e in r.json()["employees"] if e.get("email") == emp_email or e.get("name") == "Joao Silva")
    print("employee", empid)

    # assign benefit with coparticipation 20% on VR 1000 (VT 250 -> deducted 6% cap)
    r = s.post(f"{API}/benefits/assign", json={"employee_id": empid, "provider": "caju",
               "categories": {"VR": 1000, "VT": 250}, "coparticipation_pct": 20})
    assert r.status_code == 200, r.text
    print("benefit assigned; copart_pct", r.json()["card"].get("coparticipation_pct"))

    # insert a rejected atestado (2 dias) not yet deducted
    db.atestados.insert_one({"id": str(uuid.uuid4()), "employee_id": empid, "company_id": cid,
        "status": "rejeitado", "ai_analysis": {"days": 2}, "start_date": "", "end_date": ""})

    # generate monthly holerite gross 5000
    r = s.post(f"{API}/company/holerite", json={"employee_id": empid, "reference": "06/2026", "gross": 5000, "other_deductions": 0})
    assert r.status_code == 200, r.text
    h = r.json()["holerite"]
    labels = {it["label"]: it["value"] for it in h["items"]}
    print("holerite items:", labels)
    print("net", h["net"], "deductions", h["deductions"], "copart", h.get("coparticipation"), "absence_value", h.get("absence_value"))
    # expected copart = 20% of 1000 (VR only, VT excluded) = 200
    assert abs(h["coparticipation"] - 200.0) < 0.01, h["coparticipation"]
    # expected absence = 5000/30*2 = 333.33
    assert abs(h["absence_value"] - round(5000/30*2, 2)) < 0.02, h["absence_value"]
    assert any("Coparticipação" in l for l in labels), labels
    assert any("Faltas" in l for l in labels), labels
    hid = h["id"]

    # generating again should NOT re-deduct the same atestado (payroll_deducted set)
    r2 = s.post(f"{API}/company/holerite", json={"employee_id": empid, "reference": "07/2026", "gross": 5000, "other_deductions": 0})
    h2 = r2.json()["holerite"]
    assert h2.get("absence_value", 0) == 0, h2.get("absence_value")
    print("second holerite absence_value (should be 0):", h2.get("absence_value"))

    # PDF download (company)
    r = s.get(f"{API}/holerite/{hid}/pdf")
    assert r.status_code == 200 and r.headers.get("content-type", "").startswith("application/pdf"), (r.status_code, r.headers.get("content-type"))
    assert r.content[:4] == b"%PDF", r.content[:10]
    print("PDF ok, bytes:", len(r.content))

    # 13o
    r = s.post(f"{API}/company/holerite/decimo", json={"employee_id": empid, "gross": 5000, "months": 12})
    assert r.status_code == 200, r.text
    print("13o net", r.json()["holerite"]["net"])

    # contract generate
    r = s.post(f"{API}/company/contracts", json={"employee_id": empid, "salary": 5000, "role": "Analista"})
    assert r.status_code == 200, r.text
    contract = r.json()["contract"]; contract_id = contract["id"]
    print("contract", contract_id, contract["status"])

    # certified send -> expect 400 (no token configured => fallback)
    r = s.post(f"{API}/company/contracts/{contract_id}/certified")
    print("certified status", r.status_code, r.json().get("detail", "")[:80])
    assert r.status_code == 400, r.text

    # webhook rejects without secret
    r = s.post(f"{API}/webhooks/zapsign", json={"token": "x"})
    assert r.status_code == 401, r.status_code
    print("webhook without secret -> 401 OK")

    print("\nALL TESTS PASSED")

if __name__ == "__main__":
    main()
