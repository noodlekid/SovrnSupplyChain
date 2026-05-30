"""Price-fraud model — STUB service (owned by the price-model teammate).

Conforms to the RiskPlugin contract (see contracts/risk_plugin.md): POST /assess takes a
PriceModelInput and returns {"findings": [...]}. This stub returns no findings so the
backend runs end-to-end today. Replace the body of `assess` with the real model.
"""

from fastapi import FastAPI

app = FastAPI(title="Price-Fraud Model (stub)", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/assess")
def assess(body: dict) -> dict:
    # body = PriceModelInput: {attestation_id, product, produced_qty, materials, labour, consumed, context}
    # TODO(price-model): detect inflated prices; emit Finding(s) with
    #   source="price_model", category="price_anomaly", evidence={score, expected, actual}.
    return {"findings": []}
