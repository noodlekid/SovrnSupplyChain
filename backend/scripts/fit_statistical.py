"""Fit the statistical baseline offline and persist it (the governable policy artifact).

Learns precision-safe bounds from the trusted ledger. Fit on ALL non-anomalous nodes
(clean chains + the normal nodes of attack chains, excluding labelled-anomalous/perturbed
ids) so the bands reflect the full product/process variety, not just fully-clean chains.

Production note: this is a batch group-by(part, action) — embarrassingly parallel and
replaceable with streaming quantile sketches (t-digest) for an incrementally-updated,
continuously-governed baseline as the ledger grows to millions of attestations.

Usage:  uv run python -m scripts.fit_statistical [--corpus PATH]
"""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

MODEL_VERSION = "1.0"
CORPUS = Path(__file__).resolve().parents[2] / ".kit" / "training_corpus.jsonl"
OUT = Path(__file__).resolve().parents[1] / "data" / "stat_model.json"


def _num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def fit(rows: list[dict]) -> dict:
    hours_max: dict[str, float] = defaultdict(float)
    country_counts: dict[str, Counter] = defaultdict(Counter)
    name_total: Counter = Counter()
    rate_max_name: dict[str, float] = defaultdict(float)
    rate_count_name: Counter = Counter()
    rate_max_action: dict[str, float] = defaultdict(float)

    for row in rows:
        lab = row["labels"]
        anomalous = {a["attestation_id"] for a in lab.get("anomalies", [])} | set(lab.get("t4_perturbed", []))
        for a in row["chain"]["attestations"]:
            if a["attestation_id"] in anomalous:
                continue  # exclude known-bad nodes from the baseline
            act = a.get("action_type")
            nm = (a.get("output") or {}).get("name")
            c = a.get("costs") or {}
            hours, cost = _num(c.get("labour_hours")), _num(c.get("labour_cost_cad"))
            hours_max[act] = max(hours_max[act], hours)
            country_counts[nm][a.get("performed_in_country")] += 1
            name_total[nm] += 1
            if hours > 0:
                rate = cost / hours
                rate_max_name[nm] = max(rate_max_name[nm], rate)
                rate_count_name[nm] += 1
                rate_max_action[act] = max(rate_max_action[act], rate)

    return {
        "version": MODEL_VERSION,
        "fitted_at": datetime.now(timezone.utc).isoformat(),
        "labour_hours_max_by_action": dict(hours_max),
        "country_counts_by_name": {k: dict(v) for k, v in country_counts.items()},
        "name_total": dict(name_total),
        "rate_max_by_name": dict(rate_max_name),
        "rate_count_by_name": dict(rate_count_name),
        "rate_max_by_action": dict(rate_max_action),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--corpus", type=Path, default=CORPUS)
    args = ap.parse_args()
    rows = [json.loads(l) for l in args.corpus.open(encoding="utf-8")]
    model = fit(rows)
    OUT.write_text(json.dumps(model), encoding="utf-8")
    print(f"fit v{model['version']} on {len(rows)} chains (non-anomalous nodes)")
    print(f"  labour_hours_max_by_action: {model['labour_hours_max_by_action']}")
    print(f"  parts: {len(model['name_total'])}  rate-sampled parts: {len(model['rate_max_by_name'])}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
