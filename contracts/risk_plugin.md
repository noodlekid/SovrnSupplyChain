# Chain-statistical model sidecar — `POST /assess`

The grader sends **only the attestation chain** (no browser/IP metadata), so the
auto-scored "statistical" cases (`t4_*`) are about chains that are **legal on every
individual rule but anomalous versus how genuine chains look**, learned from
`training_corpus.jsonl`. Both ML teammates build this.

## Endpoint

```
POST /assess
  body: { "product_attestation_id": "att-...", "attestations": [ {<attestation>}, ... ] }   # same chain the grader sends
  resp: { "anomalies": [ { "type": "...", "attestation_id": "att-...", "details": "..." } ] }
```

## How it plugs in

- The backend ships an **in-process baseline** (timing / labour / origin). It calls this
  sidecar **only if `STAT_MODEL_URL` is set**, and **unions** your anomalies with the
  baseline (deduped by `id`+`type`).
- **Called defensively:** any error/timeout → the backend falls back to the baseline alone.
  You can never break `/verify`.
- For `t4_*` scoring only `attestation_id` matters (F1 over the perturbed ids); `type` is
  free-form. **Precision is paramount** — ~70% of chains are clean and a false flag on a
  clean chain costs that case's F1. Validate every change with `backend/scripts/calibrate.py`.

## What to detect (ground truth in `labels.t4_perturbed`)

`t4_cost_outlier`, `t4_labour_outlier`, `t4_origin_outlier`, `t4_timing_outlier`.

**Baseline already covers** (don't regress): nonstandard timestamps; `labour_hours` above the
action's clean max; `CA` forced onto a part never made in CA. **Where to add lift:**
`t4_cost` (subtle cost outliers with otherwise-normal rate/hours), borderline `t4_labour`
(hours just under the action max — likely needs a per-part model), and `t4_origin` where CA
is legitimate-but-rare for the part.

## Minimal stub

See `stat-model/app.py` — `POST /assess` returning `{"anomalies": []}`. Any language works;
FastAPI gives you a Swagger UI for free.
