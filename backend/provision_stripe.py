import os, json, urllib.request
import stripe

base = os.environ["INTEGRATION_PROXY_URL"]
job_id = "baefb69c-22e7-4fad-bd1d-6018b1cb6e96"
key = "sk-emergent-fA2E31a3a9599558cE"

req = urllib.request.Request(
    base + "/stripe/sandboxes",
    data=json.dumps({"job_id": job_id}).encode(),
    headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"},
    method="POST",
)
with urllib.request.urlopen(req) as r:
    sandbox = json.load(r)

stripe.api_key = sandbox["sandbox_secret_key"]
country = stripe.Account.retrieve()["country"]

print("COUNTRY=" + country)
print("SECRET=" + sandbox["sandbox_secret_key"])
print("PUB=" + sandbox["sandbox_publishable_key"])
print("ACCOUNT=" + sandbox["sandbox_account_id"])
print("WEBHOOK=" + sandbox["preview_webhook_secret"])
print("ONBOARDING=" + sandbox["onboarding_url"])
