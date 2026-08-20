import os, uuid, requests
from pymongo import MongoClient
from bson import ObjectId
import bcrypt

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = BASE + "/api"; AUTH = BASE + "/api/auth"
mc = MongoClient(os.environ["MONGO_URL"]); db = mc[os.environ["DB_NAME"]]

CO = "demo_empresa@nexo.com"; EMP = "demo_func@nexo.com"; PW = "Demo@123"

def hpw(p): return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

# clean previous
for e in (CO, EMP):
    db.users.delete_one({"email": e})

s = requests.Session()
r = s.post(f"{AUTH}/register", json={"name": "Demo Empresa", "email": CO, "password": PW, "role": "company"})
cid = r.json()["id"]
db.users.update_one({"_id": ObjectId(cid)}, {"$set": {"plan": "avancado", "plan_status": "active"}})

r = s.post(f"{API}/company/employees", json={"name": "Demo Funcionario", "email": EMP, "position": "Analista", "contract_type": "CLT"})
emps = s.get(f"{API}/company/employees").json()["employees"]
empid = next(e["id"] for e in emps if e["email"] == EMP)
db.users.update_one({"_id": ObjectId(empid)}, {"$set": {"password_hash": hpw(PW)}})

s.post(f"{API}/benefits/assign", json={"employee_id": empid, "provider": "caju", "categories": {"VR": 1000, "VT": 250}, "coparticipation_pct": 20})
db.atestados.insert_one({"id": str(uuid.uuid4()), "employee_id": empid, "company_id": cid, "status": "rejeitado", "ai_analysis": {"days": 2}})
s.post(f"{API}/company/holerite", json={"employee_id": empid, "reference": "06/2026", "gross": 5000, "other_deductions": 0})
s.post(f"{API}/company/holerite/decimo", json={"employee_id": empid, "gross": 5000, "months": 12})
s.post(f"{API}/company/contracts", json={"employee_id": empid, "salary": 5000, "role": "Analista"})
print("SEED DONE", CO, EMP, PW, "empid", empid)
