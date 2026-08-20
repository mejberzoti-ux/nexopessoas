import os, uuid, requests
from pymongo import MongoClient
from bson import ObjectId

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = BASE + "/api"; AUTH = BASE + "/api/auth"
mc = MongoClient(os.environ["MONGO_URL"]); db = mc[os.environ["DB_NAME"]]

def main():
    s = requests.Session()
    email = f"emp_{uuid.uuid4().hex[:6]}@t.com"
    r = s.post(f"{AUTH}/register", json={"name": "Co", "email": email, "password": "Teste@123", "role": "company"})
    cid = r.json()["id"]
    db.users.update_one({"_id": ObjectId(cid)}, {"$set": {"plan": "avancado", "plan_status": "active"}})
    empmail = f"func_{uuid.uuid4().hex[:6]}@t.com"
    s.post(f"{API}/company/employees", json={"name": "Maria Souza", "email": empmail, "position": "Analista", "contract_type": "CLT"})
    empid = next(e["id"] for e in s.get(f"{API}/company/employees").json()["employees"] if e["email"] == empmail)

    # holerite mensal 5000
    r = s.post(f"{API}/company/holerite", json={"employee_id": empid, "reference": "06/2026", "gross": 5000, "other_deductions": 0})
    h = r.json()["holerite"]; hid = h["id"]
    assert h["status"] == "rascunho", h.get("status")
    print("holerite rascunho ok; net", h["net"], "inss", h["inss"], "irrf", h["irrf"])

    # company holerites listing
    r = s.get(f"{API}/company/holerites")
    assert any(x["id"] == hid for x in r.json()["holerites"]), "listing missing"
    print("company_holerites listing ok, count", len(r.json()["holerites"]))

    # validate (no RESEND key -> pendente, folha validada)
    r = s.post(f"{API}/company/holerite/{hid}/validate")
    assert r.status_code == 200, r.text
    v = r.json()
    print("validate:", v["holerite"]["status"], "email_status", v["holerite"]["email_status"], "|", v["message"][:60])
    assert v["holerite"]["status"] == "validada"
    assert v["holerite"]["email_status"] in ("pendente", "enviado")

    # reconcile: build CSV. sys inss/irrf from holerite; introduce divergence on IRRF
    sys_inss = h["inss"]; sys_irrf = h["irrf"]; sys_net = h["net"]; sys_fgts = round(5000*0.08,2)
    csv = (f"email,inss,irrf,fgts,liquido\n"
           f"{empmail},{sys_inss},{sys_irrf+15.00},{sys_fgts},{sys_net}\n"
           f"naoexiste@x.com,100,50,80,1000\n")
    r = s.post(f"{API}/company/payroll/reconcile", json={"reference": "06/2026", "csv": csv})
    assert r.status_code == 200, r.text
    rec = r.json()
    print("reconcile count", rec["count"], "divergences", rec["divergences"])
    row = next(x for x in rec["rows"] if x.get("matched"))
    assert row["has_divergence"] is True, row
    assert row["fields"]["irrf"]["ok"] is False and abs(row["fields"]["irrf"]["diff"] - 15.0) < 0.01, row["fields"]["irrf"]
    assert row["fields"]["inss"]["ok"] is True, row["fields"]["inss"]
    unmatched = next(x for x in rec["rows"] if not x.get("matched"))
    assert unmatched["matched"] is False
    print("reconcile divergence detection ok (IRRF +15, INSS ok, unmatched flagged)")
    print("\nALL EMAIL/RECONCILE TESTS PASSED")

if __name__ == "__main__":
    main()
