# "RiskPlugin" Contract

This is the interface between the verification backend and the price+threat models.

```
POST /assess
  Request body:  ThreatModelInput   (threat model)   OR   PriceModelInput   (price model)
  Response body: { "findings": [ Finding, ... ] }     // AssessResponse
```

- Return `{"findings": []}` when nothing is suspicious.
- Emit **zero or more `Finding`s** (same shape the crypto/structural checks use — see
  `finding.schema.json`). The backend merges them straight into the `VerificationReport`.
- **The backend calls you defensively**: if `/assess` errors or times out, it records a
  low severity `incomplete_data` finding and continues.

---

## Threat-detection model (submission metadata)

Runs at ingest (`POST /v1/attestations`). Flags suspicious submissions from
browser/IP/timing signals.

```jsonc
// ThreatModelInput
{
  "attestation_id": "att_42",
  "supplier_id": "supplier:acme-aero",
  "submission": {
    "ip": "203.0.113.7",
    "user_agent": "Mozilla/5.0 ...",
    "headers": { "accept-language": "en-CA", "...": "..." },
    "client_ts": "2026-05-29T12:00:00Z",
    "server_ts": "2026-05-29T12:00:01Z",
    "session_id": "sess_abc",
    "geo_hint": "CA-ON",
    "prior_submissions_from_ip": 3
  }
}
```

Emit findings with:
- `"source": "threat_model"`, `"category": "suspicious_submission"`
- `"severity"`: (`low`..`critical`), `"confidence"`: a probability that the model provides
- `"evidence": { "score": 0.91, "subtype": "datacenter_ip", ... }` put the raw score in
  `evidence.score` and a machine-readable reason in `evidence.subtype`.
- `"subject": { "attestation_ids": ["att_42"], "supplier_ids": ["supplier:acme-aero"] }`

---

## Price-fraud model (inflated prices)

Runs at ingest and again during verification.

```jsonc
// PriceModelInput
{
  "attestation_id": "att_42",
  "product": "parachute-canopy",
  "produced_qty": { "amount": "100", "unit": "ea" },
  "materials": [ { "country": "CA", "kind": "MATERIAL", "amount": "1200.00", "unit_cost": "12.00" } ],
  "labour":    [ { "country": "CA", "kind": "LABOUR",   "amount": "800.00",  "unit_cost": null } ],
  "consumed":  [ { "ref_id": "att_7", "product": "fabric",
                   "quantity": { "amount": "120", "unit": "m2" }, "upstream_unit_cost": "3.10" } ],
  "context":   { "peer_unit_costs_for_product": ["11.50", "12.10", "12.40"] }  // optional, backend-enriched
}
```

Emit findings with:
- `"source": "price_model"`, `"category": "price_anomaly"`
- `"evidence": { "score": 0.87, "subtype": "inflated_unit_cost", "expected": "12.0", "actual": "31.0" }`
- `"subject": { "attestation_ids": ["att_42"], "product": "parachute-canopy" }`

---

## `Finding` shape (what you return)

See `finding.schema.json` for the full schema. Minimum viable finding:

```jsonc
{
  "id": "f_price_001",                 // unique within your response
  "category": "price_anomaly",
  "source": "price_model",
  "severity": "high",
  "confidence": 0.87,
  "title": "Unit cost ~2.6x peer median",
  "detail": "att_42 reports $31.00/ea vs peer median $12.00/ea with no added transformation.",
  "subject": { "attestation_ids": ["att_42"], "product": "parachute-canopy" },
  "evidence": { "score": 0.87, "subtype": "inflated_unit_cost", "expected": "12.0", "actual": "31.0" },
  "source_version": "price-model@0.1.0"
}
```

## Minimal stub service (Python / FastAPI)

```python
from fastapi import FastAPI
app = FastAPI()

@app.post("/assess")
def assess(body: dict):
    return {"findings": []} 

@app.get("/health")
def health():
    return {"status": "ok"}
```

## How the backend reaches you

The backend reads your service URL from an environment variable
(`THREAT_MODEL_URL` / `PRICE_MODEL_URL`, e.g. `http://threat-model:8000`) and POSTs to
`{URL}/assess`. In `docker-compose.yml` your service name is the host. Unset/unreachable