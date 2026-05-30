# `/contracts` — generated interfaces

Generated from the backend's Pydantic models (the source of truth). Regenerate with:

```bash
cd backend && uv run python -m scripts.export_contracts
```

| File | What |
|---|---|
| `api.openapi.yaml` / `.json` | The `POST /verify` HTTP surface (OpenAPI 3.1) |
| `verify_request.schema.json` | Request: `{ product_attestation_id, attestations[] }` |
| `verify_response.schema.json` | Response: `{ canadian_content_percentage, designation, chain_valid, anomalies[] }` |
| `attestation.schema.json` | The attestation shape (matches the event `spec/attestation-schema.md`) |
| `anomaly.schema.json` | `{ type, attestation_id, details }` |
| `risk_plugin.md` | The chain-statistical sidecar contract (`POST /assess`) for the ML teammates |

The attestation/canonicalization/crypto rules are the event kit's — the backend vendors
`reference_lib` and matches the golden vectors byte-for-byte.
