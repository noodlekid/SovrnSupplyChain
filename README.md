# Cryptographic Provenance for Canadian Supply Chains

A verification backend for signed supply-chain attestation chains: it walks the
chain-of-custody DAG, computes **Canadian-content %** and **designation**
(`product_of_canada` / `made_in_canada` / `none`), and detects integrity + statistical
anomalies. Built to the event spec; the verifier is the only auto-graded component.

```
backend/        # the scored FastAPI service — POST /verify on :8000 (the work lives here)
  reference_lib/  # vendored event crypto/canonicalization (byte-exact; golden-tested)
  data/           # supplier + anchor registries, fitted statistical model
  scripts/        # calibrate.py (self-score on the corpus), fit_statistical.py, export_contracts.py
contracts/      # generated OpenAPI + JSON Schemas + the stat-model sidecar contract
stat-model/     # chain-statistical model sidecar (stub; the ML teammates' pivot target)
docker-compose.yml
```

## Quick start

```bash
docker compose up --build          # backend at http://localhost:8000  (Swagger at /docs)

# or locally:
cd backend && uv sync --extra dev
uv run uvicorn app.api:app --port 8000
uv run pytest                                  # worked-example golden test
uv run python -m scripts.calibrate             # self-score vs the training corpus
python ../.kit/self_test.py http://localhost:8000/verify   # the official scorer (HTTP)
```

## How it scores

Against the 1,000-chain training corpus (mirrors the held-out grader): **97.8%** overall —
spec-correct percentage/designation, deterministic integrity anomalies at 99–100% with
`precision 0.99 / recall 1.0`, and a precision-first statistical detector for the `t4_*`
cases (timing 100%, labour 79%, origin 76%, cost 59%).

Design highlights: vendored `reference_lib` (signatures/hashes match byte-for-byte); a
flat-sum content computation per `spec/computation.md`; anomaly attribution that matches the
labels (downstream `parent_hash_mismatch` from tampering is reported, cycle artifacts are
not); and a statistical model **fit offline on clean chains** so it almost never
false-positives the ~70% clean chains (F1 punishes over-flagging).

`STAT_MODEL_URL` enables a teammate's stronger statistical sidecar (`contracts/risk_plugin.md`);
the backend scores fully standalone without it.

## Performance & scalability

Verification is **stateless and O(nodes)** — pure dictionary lookups + canonicalization +
one Ed25519 verify per node — so capacity = single-instance throughput × workers × replicas.

- **Component breakdown dashboard** (`uv run python -m scripts.perf_report` →
  [`bench/perf_report.html`](bench/perf_report.html), self-contained, opens in any browser):
  per-verify time by component — **Ed25519 verify ~75%**, canonicalization+hash ~19%, everything
  else (graph build, structural/mass-balance checks, statistical detector, cost/designation,
  response assembly) <6% combined. Confirms the crypto verify is the floor.
- **Profile-driven optimization** (`scripts/benchmark.py`): canonicalizing each node once
  (memoized hash, reused for signature + content-hash + every child link) + a fast path in
  `reference_lib._escape_string` cut CPU **2.35×** (14.2s → 6.1s per 1,000 verifies) with the
  golden vectors still byte-identical. Single core ≈ **315 verifies/s**; the floor is now
  Ed25519 verify itself.
- **Multi-core / multi-instance** (`scripts/loadtest.py`): one container, 4 workers →
  **~970 req/s, p95 30 ms, 0 errors**. Stateless replicas behind a load balancer scale ~linearly:

  ```bash
  docker compose -f docker-compose.scale.yml up --build --scale backend=4   # nginx :8080 → N replicas
  uv run python -m scripts.loadtest http://localhost:8080/verify --concurrency 32
  ```
- **Model fitting scales offline** (`scripts/fit_statistical.py`): a group-by(part, action) over
  the historical ledger — parallelizable and replaceable with streaming quantile sketches
  (t-digest) for incremental updates as the ledger grows to millions of attestations.
- **Where the Ed25519 floor is** (`uv run python -m scripts.crypto_bench` →
  [`bench/crypto_report.html`](bench/crypto_report.html)): a single verify is **~71 µs — the
  OpenSSL C floor**, so *no language port makes one verify 5–10× faster* (Go/Rust run the same
  Curve25519 math). Measured here, adding threads is **flat ×1.0 — PyCA holds the GIL**, so
  multi-core throughput comes from processes/replicas (above), not threads. Batch verification is
  a **~2× ceiling** needing a native extension → deliberately deferred to protect the byte-exact score.
- **Verification cache** (`app/checks.py`; on by default, `VERIFY_CACHE_SIZE` tunes/disables):
  a verify result is a pure function of *(canonical bytes, signature, public key)*, so it is
  memoized — skipping re-verification when the same sub-component attestation recurs across many
  product chains. A **pure accelerator: results are byte-identical** (equivalence-tested in
  `tests/test_verify_cache.py`; self_test still 97.8%) and per-process, so statelessness holds;
  live stats at **`GET /health`**. Speedup scales with reuse (**≈×10 at 90%** hit-rate) — a
  production lever (≈0 on the grader's independent chains, and throughput doesn't affect the score).

## Governance

The statistical baseline is a **policy artifact, not hidden code**: `data/stat_model.json` is
**versioned** (`version`, `fitted_at`) and exposed at **`GET /v1/model`** (bands, thresholds,
parts modeled) for oversight/audit. Thresholds/bands are data (government-tunable) separate from
detection code, and every anomaly carries a human-readable `details` reason ("rate $110/hr exceeds
the $105/hr band for BLDC motor") → review, appeal, due process. The model can be authority-signed
(mirroring the anchor registry) so verifiers confirm an authentic, tamper-evident baseline.
