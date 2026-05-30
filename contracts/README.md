# `/contracts` — the frozen team interfaces

This directory is the **integration backbone**. Everything here is generated from the
backend's Pydantic models (the single source of truth) — **do not hand-edit the
generated files**. Regenerate with:

```bash
cd backend
uv run python -m scripts.export_contracts
```

## What's here

| File | What it is | Who consumes it |
|---|---|---|
| `api.openapi.yaml` / `.json` | Full HTTP surface (OpenAPI 3.1) | Frontend (client codegen, mock server) |
| `finding.schema.json` | The universal `Finding` shape | Both ML models + frontend |
| `verification_report.schema.json` | The purchaser-facing read model | Frontend |
| `identity.schema.json` | Supplier / auditor / authority records | Frontend, auditors |
| `attestation_content.schema.json` | The signed body (PROVISIONAL) | Supplier UI |
| `signed_envelope.schema.json` | DSSE envelope wrapping the content | Supplier UI |
| `attestation_submission.schema.json` | `POST /v1/attestations` body | Supplier UI |
| `threat_model_input.schema.json` | Input to the threat sidecar | Threat-model dev |
| `price_model_input.schema.json` | Input to the price sidecar | Price-model dev |
| `risk_plugin.md` | The `POST /assess` sidecar contract | Both ML model devs |

> **Provisional:** `attestation_content` / `signed_envelope` reflect a *self-defined*
> schema for pre-event development. They are swapped for the organizers' real schema at
> event kickoff — behind the backend's `adapters/` seam — without changing the rest.

## Frontend: three ways to use the spec

1. **Live Swagger UI** — run the backend, open `http://localhost:8000/docs` ("Try it out").
2. **Typed client** — `npx openapi-typescript contracts/api.openapi.yaml -o src/api-types.ts`
   (or `orval` for a full client).
3. **Mock server** (build the UI before backend logic exists) —
   `npx @stoplight/prism-cli mock contracts/api.openapi.yaml`.

## ML model devs

See **`risk_plugin.md`**. Build a service with `POST /assess` that returns
`{ "findings": [ ... ] }`. The backend ships a stub, so it runs without you and switches
to your service via the `THREAT_MODEL_URL` / `PRICE_MODEL_URL` env vars.
