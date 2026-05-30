"""In-process calibration against the labeled training corpus.

Mirrors self_test.py's per-case scoring EXACTLY, but runs verify_chain() directly (no
HTTP) for fast iteration, and adds diagnostics: per-attack breakdown, global anomaly
precision/recall, and the worst false-positive cases (clean chains we wrongly flag —
the biggest F1 risk since ~70% of chains are clean).

Usage:  uv run python -m scripts.calibrate [--limit N] [--corpus PATH] [--show-fp N]
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

from app.verify import verify_chain

PCT_TOL, PCT_ZERO = 0.5, 5.0
DEFAULT_CORPUS = Path(__file__).resolve().parents[2] / ".kit" / "training_corpus.jsonl"


def _ids_by(anoms):
    d = {}
    for a in anoms or []:
        d.setdefault(a.get("attestation_id"), set()).add(a.get("type"))
    return d


def score_case(kind, expected, t4_perturbed, response):
    if kind.startswith("t4_"):
        truth = set(t4_perturbed)
        flagged = {a.get("attestation_id") for a in response.get("anomalies", [])}
        tp = len(truth & flagged)
        prec = tp / len(flagged) if flagged else 0.0
        rec = tp / len(truth) if truth else 1.0
        return 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
    try:
        diff = abs(float(response.get("canadian_content_percentage", -999)) - expected["canadian_content_percentage"])
    except (TypeError, ValueError):
        diff = 1e9
    pct = 1.0 if diff <= PCT_TOL else max(0.0, 1 - (diff - PCT_TOL) / (PCT_ZERO - PCT_TOL))
    desig = 1.0 if response.get("designation") == expected["designation"] else 0.0
    exp_map, resp_map = _ids_by(expected["anomalies"]), _ids_by(response.get("anomalies"))
    exp_ids, resp_ids = set(exp_map), set(resp_map)
    tp = exp_ids & resp_ids
    if not exp_ids and not resp_ids:
        f1 = 1.0
    elif not exp_ids or not resp_ids:
        f1 = 0.0
    else:
        prec, rec = len(tp) / len(resp_ids), len(tp) / len(exp_ids)
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
    classif = (sum(1 for i in tp if exp_map[i] & resp_map[i]) / len(tp)) if tp else (1.0 if not exp_ids else 0.0)
    return 0.30 * pct + 0.35 * f1 + 0.20 * desig + 0.15 * classif


def run(rows, show_fp=0):
    agg = defaultdict(lambda: [0.0, 0])
    total = 0.0
    # global anomaly id confusion (non-t4 only)
    g_tp = g_fp = g_fn = 0
    fp_examples = []
    for row in rows:
        lab = row["labels"]
        kind = lab.get("attack", "clean")
        r = verify_chain(row["chain"]["product_attestation_id"], row["chain"]["attestations"])
        resp = {
            "canadian_content_percentage": r.canadian_content_percentage,
            "designation": r.designation.value,
            "anomalies": [{"attestation_id": a.attestation_id, "type": a.type} for a in r.anomalies],
        }
        s = score_case(kind, lab, lab.get("t4_perturbed", []), resp)
        total += s
        agg[kind][0] += s
        agg[kind][1] += 1
        if not kind.startswith("t4_"):
            exp_ids = {a["attestation_id"] for a in lab["anomalies"]}
            got_ids = {a["attestation_id"] for a in resp["anomalies"]}
            g_tp += len(exp_ids & got_ids)
            g_fp += len(got_ids - exp_ids)
            g_fn += len(exp_ids - got_ids)
            if (got_ids - exp_ids) and len(fp_examples) < show_fp:
                fp_examples.append((kind, sorted(a["type"] for a in resp["anomalies"]), row["chain"]["product_attestation_id"]))

    n = len(rows)
    print(f"\noverall: {total / n * 100:.1f}%  ({n} cases)\n")
    print(f"{'category':28s}  avg     n")
    for k in sorted(agg):
        v = agg[k]
        print(f"{k:28s}  {v[0]/v[1]*100:5.1f}  {v[1]:4d}")
    prec = g_tp / (g_tp + g_fp) if (g_tp + g_fp) else 1.0
    rec = g_tp / (g_tp + g_fn) if (g_tp + g_fn) else 1.0
    print(f"\nanomaly id precision={prec:.3f} recall={rec:.3f}  (tp={g_tp} fp={g_fp} fn={g_fn})")
    for kind, types, pid in fp_examples:
        print(f"  FP [{kind}] flagged {types} on {pid}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--corpus", type=Path, default=DEFAULT_CORPUS)
    ap.add_argument("--show-fp", type=int, default=0)
    args = ap.parse_args()
    rows = [json.loads(l) for l in args.corpus.open(encoding="utf-8")]
    if args.limit:
        rows = rows[: args.limit]
    run(rows, show_fp=args.show_fp)


if __name__ == "__main__":
    main()
