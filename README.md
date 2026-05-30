# Cryptographic Provenance for Canadian Supply Chains

Verifies cryptographically signed supplier attestations, walks the chain-of-custody DAG,
computes the **Canadian-content** designation ("Product of Canada" / "Made in Canada"),
and detects tampering, replay, quantity, structural, and incomplete-data anomalies.

This repo is a Docker Compose project. The **backend** is the scored core; the two ML
**model sidecars** and the **frontend** plug in behind frozen contracts.

```
backend/        #the scored verification service (FastAPI). The work lives here.
contracts/      # interfaces
threat-model/   # metadata threat-detection model, stub
price-model/    # price-inflation fraud model, stub
frontend/       # supplier + purchaser UIs, stub
docker-compose.yml
```

## Quick start

```bash
# Whole stack (backend + both model stubs):
docker compose up --build
#   Swagger:  http://localhost:8000/docs

# Backend only, locally (uv):
cd backend
uv sync --extra dev
uv run uvicorn app.api:app --reload           # http://localhost:8000/docs
uv run python -m scripts.scorecard            # self-test scorecard (all fixtures)
uv run python -m scripts.export_contracts     # regenerate /contracts from the models
```

A fresh backend is **seeded with a demo drone chain**, so it's immediately demoable:
`GET /v1/products/{root}/verification` returns a real report (the root hash is logged /
discoverable via `GET /v1/identities` + the seeded data).

## What the backend does (design highlights)

- **Content-addressed attestations** signed with **Ed25519** in a **DSSE envelope** (PAE),
  so tampering is self-evident and the chain is a Merkle-DAG. (`app/adapters/`, `app/model.py`)
- **Accumulate-don't-fail-fast pipeline** of 8 stages emitting structured `Finding`s:
  completeness, tamper, signature, authorization, structural/DAG, temporal, replay,
  mass-balance. (`app/pipeline.py`)
- **Canadian-content as an interval**, not a scalar — missing data widens `[lo, hi]` and
  yields an `INDETERMINATE`/`TENTATIVE` designation instead of crashing. (`app/cost.py`)
- **Trust state orthogonal to designation** — a chain can compute to 100% Canadian yet be
  `COMPROMISED` (e.g. a forged signer); clean math never launders a bad chain.
- **Mass-balance** distinguishes legitimate fan-out from a real double-spend (consumed ≤
  produced), avoiding false positives.
- **Risk plugins** (threat + price models) emit the *same* `Finding` shape via HTTP and are
  called defensively — a model that fails can never block verification. (`app/risk.py`)

See [the implementation plan](../.claude/plans/) for the full rationale and the event-day
swap strategy (only `backend/app/adapters/` + the provisional schema change at kickoff).

## For teammates

Start at **[`contracts/README.md`](contracts/README.md)**:
- **Frontend** → `contracts/api.openapi.yaml` (Swagger UI, client codegen, or a Prism mock).
- **Threat / price model devs** → `contracts/risk_plugin.md` (build `POST /assess`).
- **Everyone** → the shared `Finding` and `VerificationReport` shapes are the backbone.

## Status

Backend M0–M7 complete and tested (crypto seam, fixtures, pipeline, cost/designation, risk
integration, HTTP API, Docker, test suite + scorecard). The attestation schema, canonical
serialization rule, supplier registry format, and Ed25519 reference library are **swapped in
at event-day** behind the `backend/app/adapters/` seam — no architectural changes needed.
