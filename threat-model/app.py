"""Threat-detection model

Conforms to the RiskPlugin contract (see contracts/risk_plugin.md): POST /assess takes a
ThreatModelInput and returns {"findings": [...]}. This stub returns no findings so the
backend runs end-to-end today. Replace the body of `assess` with the real model.
"""

from fastapi import FastAPI

app = FastAPI(title="Threat Detection Model (stub)", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/assess")
def assess(body: dict) -> dict:
    # body = ThreatModelInput: {attestation_id, supplier_id, submission:{ip,user_agent,...}}
    # TODO(threat-model): score submission metadata; emit Finding(s) with
    #   source="threat_model", category="suspicious_submission", evidence.score=<0..1>.
    return {"findings": []}
