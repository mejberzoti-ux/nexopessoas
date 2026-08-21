import os, json, urllib.request
import stripe

base = os.environ["INTEGRATION_PROXY_URL"]
job_id = os.environ["STRIPE_PROVISION_JOB_ID"]
key = os.environ["EMERGENT_LLM_KEY"]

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
