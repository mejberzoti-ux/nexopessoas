"""Idempotent Stripe catalog setup for Nexo Pessoas B2B plans (BRL)."""
import os
from dotenv import load_dotenv
from pathlib import Path
import stripe

load_dotenv(Path(__file__).parent / ".env")
stripe.api_key = os.environ["STRIPE_SECRET_KEY"]

SAAS_TAX_CODE = "txcd_10103001"

CATALOG = [
    {
        "emergent_product_id": "nexo_basico",
        "name": "Nexo Pessoas — Plano Básico",
        "tax_code": SAAS_TAX_CODE,
        "prices": [
            {"lookup_key": "basico_mensal",  "amount": 19900,  "currency": "brl", "interval": "month", "interval_count": 1},
            {"lookup_key": "basico_anual",   "amount": 199000, "currency": "brl", "interval": "year",  "interval_count": 1},
            {"lookup_key": "basico_bianual", "amount": 358200, "currency": "brl", "interval": "year",  "interval_count": 2},
            {"lookup_key": "basico_anual_avista",   "amount": 199000, "currency": "brl", "onetime": True},
            {"lookup_key": "basico_bianual_avista", "amount": 358200, "currency": "brl", "onetime": True},
        ],
    },
    {
        "emergent_product_id": "nexo_intermediario",
        "name": "Nexo Pessoas — Plano Intermediário",
        "tax_code": SAAS_TAX_CODE,
        "prices": [
            {"lookup_key": "inter_mensal",  "amount": 49900,  "currency": "brl", "interval": "month", "interval_count": 1},
            {"lookup_key": "inter_anual",   "amount": 499000, "currency": "brl", "interval": "year",  "interval_count": 1},
            {"lookup_key": "inter_bianual", "amount": 898200, "currency": "brl", "interval": "year",  "interval_count": 2},
            {"lookup_key": "inter_anual_avista",   "amount": 499000, "currency": "brl", "onetime": True},
            {"lookup_key": "inter_bianual_avista", "amount": 898200, "currency": "brl", "onetime": True},
        ],
    },
    {
        "emergent_product_id": "nexo_avancado",
        "name": "Nexo Pessoas — Plano Avançado",
        "tax_code": SAAS_TAX_CODE,
        "prices": [
            {"lookup_key": "avancado_mensal",  "amount": 99900,   "currency": "brl", "interval": "month", "interval_count": 1},
            {"lookup_key": "avancado_anual",   "amount": 999000,  "currency": "brl", "interval": "year",  "interval_count": 1},
            {"lookup_key": "avancado_bianual", "amount": 1798200, "currency": "brl", "interval": "year",  "interval_count": 2},
            {"lookup_key": "avancado_anual_avista",   "amount": 999000,  "currency": "brl", "onetime": True},
            {"lookup_key": "avancado_bianual_avista", "amount": 1798200, "currency": "brl", "onetime": True},
        ],
    },
]


def get_or_create_product(entry):
    for p in stripe.Product.list(active=True).auto_paging_iter():
        if p.to_dict().get("metadata", {}).get("emergent_product_id") == entry["emergent_product_id"]:
            return p
    return stripe.Product.create(
        name=entry["name"], tax_code=entry.get("tax_code"),
        metadata={"managed_by": "emergent", "emergent_product_id": entry["emergent_product_id"]},
    )


def sync_price(product, p):
    onetime = p.get("onetime", False)
    existing = stripe.Price.list(lookup_keys=[p["lookup_key"]], active=True, limit=1).data
    if existing:
        e = existing[0]
        rec = e.recurring or {}
        mismatch = e.unit_amount != p["amount"] or e.currency != p["currency"]
        if onetime:
            mismatch = mismatch or bool(rec)
        else:
            mismatch = mismatch or rec.get("interval") != p["interval"] or rec.get("interval_count") != p["interval_count"]
        if mismatch:
            stripe.Price.modify(e.id, active=False)
            existing = []
    if not existing:
        kwargs = dict(product=product.id, unit_amount=p["amount"], currency=p["currency"],
                      lookup_key=p["lookup_key"], transfer_lookup_key=True)
        if not onetime:
            kwargs["recurring"] = {"interval": p["interval"], "interval_count": p["interval_count"]}
        stripe.Price.create(**kwargs)
        print(f"  created price {p['lookup_key']}{' (à vista)' if onetime else ''}")
    else:
        print(f"  ok price {p['lookup_key']}")


def main():
    for entry in CATALOG:
        product = get_or_create_product(entry)
        print(f"Product: {entry['name']} ({product.id})")
        for p in entry["prices"]:
            sync_price(product, p)
    print("Catalog sync complete.")


if __name__ == "__main__":
    main()
