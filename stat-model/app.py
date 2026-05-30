"""Chain-statistical model — STUB (the pivot target for both ML teammates).

The grader sends NO browser/IP metadata, so the auto-scored "statistical" cases (t4_*)
are learned from chain economics/structure in training_corpus.jsonl: cost / labour /
origin / timing outliers that are legal per-rule but anomalous vs genuine chains.

Contract (see contracts/risk_plugin.md):
    POST /assess
      body: { "product_attestation_id": "...", "attestations": [ {<attestation>}, ... ] }
      resp: { "anomalies": [ { "type", "attestation_id", "details" }, ... ] }

The backend ships an in-process baseline (timing/labour/origin) and calls this sidecar
only if STAT_MODEL_URL is set, AUGMENTING the baseline. Returning [] is always safe.
Replace the body of `assess` with the real model (aim to lift t4_cost / borderline
t4_labour / t4_origin recall WITHOUT flagging clean chains — precision is paramount).
"""

from fastapi import FastAPI

app = FastAPI(title="Chain-Statistical Model (stub)", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/assess")
def assess(body: dict) -> dict:
    # TODO(ml): learn outliers from training_corpus.jsonl; return anomalies on perturbed ids.
    return {"anomalies": []}
