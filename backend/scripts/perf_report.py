"""Per-component performance report for the verify pipeline → a self-contained HTML dashboard.

Times the non-overlapping components of a verify so they sum to the real per-verify latency,
then renders an interactive Chart.js dashboard (Chart.js inlined → works offline for the demo).

Usage:  uv run python -m scripts.perf_report [--rep 5]
Outputs: bench/perf_data.json , bench/perf_report.html
"""

from __future__ import annotations

import argparse
import hashlib
import json
import platform
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from reference_lib import canonical_serialize

from app import compute
from app.checks import _verify_sig, detect, verify_cache_clear
from app.graph import Chain
from app.registry import default_registry
from app.schemas import INTEGRITY_ANOMALY_TYPES, VerifyResponse
from app.statistical import default_detector
from app.verify import _dedupe

ROOT = Path(__file__).resolve().parents[2]
CORPUS = ROOT / ".kit" / "training_corpus.jsonl"
BENCH = ROOT / "bench"

# Display order + colours for the dashboard.
COMPONENTS = [
    ("Canonicalization + hash", "#2563eb"),
    ("Ed25519 verify", "#7c3aed"),
    ("Other deterministic checks", "#0891b2"),
    ("Statistical detector", "#059669"),
    ("Graph build", "#d97706"),
    ("Cost % + designation", "#dc2626"),
    ("Response assembly", "#64748b"),
]

pc = time.perf_counter


def measure(chains: list[dict], reps: int) -> dict[str, float]:
    acc: dict[str, float] = defaultdict(float)
    reg = default_registry
    for _ in range(reps):
        for ch in chains:
            pid, atts = ch["product_attestation_id"], ch["attestations"]

            t = pc(); chain = Chain(pid, atts); acc["Graph build"] += pc() - t

            t = pc()
            canon: dict[str, bytes] = {}
            for aid, att in chain.by_id.items():
                cb = canonical_serialize(att, exclude_signature=True)
                canon[aid] = cb
                hashlib.sha256(cb).hexdigest()
            acc["Canonicalization + hash"] += pc() - t

            verify_cache_clear()  # measure COLD verify — the cache is a separate lever (see crypto_bench)
            t = pc()
            for aid, att in chain.by_id.items():
                pub = reg.supplier_pubkey(att.get("supplier_id"))
                if pub is not None:
                    _verify_sig(canon[aid], att.get("signature"), pub)
            acc["Ed25519 verify"] += pc() - t

            verify_cache_clear()  # detect() re-verifies internally — keep that cold too
            t = pc(); anomalies = detect(chain, reg); acc["_detect_total"] += pc() - t
            t = pc(); stat = default_detector(chain); acc["Statistical detector"] += pc() - t

            t = pc()
            pctv, total = compute.canadian_percentage(atts)
            last_sub = compute.last_substantial_transformation(chain)
            desig = compute.designation(pctv, total, last_sub)
            acc["Cost % + designation"] += pc() - t

            merged = _dedupe(anomalies + stat)
            t = pc()
            VerifyResponse(
                product_attestation_id=pid,
                canadian_content_percentage=round(pctv, 2),
                designation=desig,
                chain_valid=not any(a.type in INTEGRITY_ANOMALY_TYPES for a in merged),
                anomalies=merged,
            )
            acc["Response assembly"] += pc() - t

    # detect contains the canon+verify work; isolate the remainder.
    acc["Other deterministic checks"] = max(
        0.0, acc.pop("_detect_total") - acc["Canonicalization + hash"] - acc["Ed25519 verify"]
    )
    return acc


def throughput(chains: list[dict], reps: int) -> float:
    """Clean end-to-end verify_chain throughput (no per-phase timers)."""
    from app.verify import verify_chain

    t = pc()
    for _ in range(reps):
        for ch in chains:
            verify_chain(ch["product_attestation_id"], ch["attestations"])
    dt = pc() - t
    return reps * len(chains) / dt


def build_report(chains: list[dict], reps: int) -> dict:
    acc = measure(chains, reps)
    tput = throughput(chains, reps)
    ms_per_verify = 1000.0 / tput
    total = sum(acc.values()) or 1.0
    components = []
    for name, color in COMPONENTS:
        pct = 100.0 * acc.get(name, 0.0) / total
        components.append({"name": name, "color": color, "pct": round(pct, 2),
                           "ms": round(pct / 100.0 * ms_per_verify, 4)})
    components.sort(key=lambda c: c["ms"], reverse=True)
    nodes = sum(len(c["attestations"]) for c in chains)
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "env": {"python": platform.python_version(), "platform": platform.platform()},
        "corpus": {"chains": len(chains), "nodes": nodes, "nodes_per_chain": round(nodes / len(chains), 1)},
        "reps": reps,
        "throughput_per_sec": round(tput, 1),
        "ms_per_verify": round(ms_per_verify, 3),
        "components": components,
    }


def render_html(data: dict) -> str:
    chartjs_path = BENCH / "chart.umd.min.js"
    chartjs = chartjs_path.read_text(encoding="utf-8") if chartjs_path.exists() else ""
    chart_tag = f"<script>{chartjs}</script>" if chartjs else \
        '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>'
    return _HTML.replace("/*__CHARTJS__*/", chart_tag).replace("__DATA__", json.dumps(data))


_HTML = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Provenance Verifier — Performance</title>
/*__CHARTJS__*/
<style>
  :root{--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--bg:#f8fafc}
  *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--ink);
    font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  .wrap{max-width:1040px;margin:0 auto;padding:32px 24px}
  h1{font-size:24px;margin:0 0 4px} .sub{color:var(--muted);margin:0 0 24px}
  .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:24px}
  .card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px}
  .card .n{font-size:26px;font-weight:700} .card .l{color:var(--muted);font-size:13px}
  .panels{display:grid;grid-template-columns:1.5fr 1fr;gap:18px}
  .panel{background:#fff;border:1px solid var(--line);border-radius:12px;padding:18px}
  .panel h2{font-size:15px;margin:0 0 12px}
  table{width:100%;border-collapse:collapse;margin-top:18px;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}
  th,td{padding:10px 14px;text-align:left;border-bottom:1px solid var(--line);font-size:14px}
  th{background:#f1f5f9;color:var(--muted);font-weight:600} td.r{text-align:right;font-variant-numeric:tabular-nums}
  .dot{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px;vertical-align:middle}
  .foot{color:var(--muted);font-size:12px;margin-top:18px}
  @media(max-width:820px){.cards{grid-template-columns:repeat(2,1fr)}.panels{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
  <h1>Cryptographic Provenance Verifier — Performance</h1>
  <p class="sub" id="sub"></p>
  <div class="cards" id="cards"></div>
  <div class="panels">
    <div class="panel"><h2>Time per verify, by component (ms)</h2><canvas id="bar" height="220"></canvas></div>
    <div class="panel"><h2>Share of compute</h2><canvas id="ring" height="220"></canvas></div>
  </div>
  <table id="tbl"><thead><tr><th>Component</th><th class="r">ms / verify</th><th class="r">share</th></tr></thead><tbody></tbody></table>
  <p class="foot" id="foot"></p>
</div><script>
const D = __DATA__;
const labels = D.components.map(c=>c.name), ms = D.components.map(c=>c.ms), colors = D.components.map(c=>c.color);
document.getElementById('sub').textContent =
  `${D.throughput_per_sec.toLocaleString()} verifies/sec single core · ${D.ms_per_verify} ms/verify · ${D.corpus.chains.toLocaleString()} chains, ${D.corpus.nodes_per_chain} nodes/chain`;
const cards=[['throughput_per_sec','verifies / sec (1 core)',v=>v.toLocaleString()],
  ['ms_per_verify','ms / verify',v=>v],['__nodes','avg nodes / chain',()=>D.corpus.nodes_per_chain],
  ['__top','heaviest component',()=>D.components[0].name]];
document.getElementById('cards').innerHTML = cards.map(([k,l,f])=>
  `<div class="card"><div class="n">${f(D[k])}</div><div class="l">${l}</div></div>`).join('');
new Chart(document.getElementById('bar'),{type:'bar',
  data:{labels,datasets:[{data:ms,backgroundColor:colors,borderRadius:5}]},
  options:{indexAxis:'y',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${c.parsed.x} ms`}}},
    scales:{x:{title:{display:true,text:'ms per verify'},grid:{color:'#eef2f7'}},y:{grid:{display:false}}}}});
new Chart(document.getElementById('ring'),{type:'doughnut',
  data:{labels,datasets:[{data:D.components.map(c=>c.pct),backgroundColor:colors,borderWidth:0}]},
  options:{cutout:'58%',plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:11}}},
    tooltip:{callbacks:{label:c=>` ${c.label}: ${c.parsed}%`}}}}});
document.querySelector('#tbl tbody').innerHTML = D.components.map(c=>
  `<tr><td><span class="dot" style="background:${c.color}"></span>${c.name}</td>
   <td class="r">${c.ms}</td><td class="r">${c.pct}%</td></tr>`).join('');
document.getElementById('foot').textContent =
  `Measured ${D.reps} reps over the ${D.corpus.chains}-chain corpus · Python ${D.env.python} · ${D.env.platform} · generated ${D.generated_at}`;
</script></body></html>"""


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rep", type=int, default=5)
    ap.add_argument("--corpus", type=Path, default=CORPUS)
    args = ap.parse_args()
    chains = [json.loads(l)["chain"] for l in args.corpus.open(encoding="utf-8")]
    for c in chains[:50]:  # warm
        from app.verify import verify_chain
        verify_chain(c["product_attestation_id"], c["attestations"])
    data = build_report(chains, args.rep)
    BENCH.mkdir(exist_ok=True)
    (BENCH / "perf_data.json").write_text(json.dumps(data, indent=2), encoding="utf-8")
    (BENCH / "perf_report.html").write_text(render_html(data), encoding="utf-8")
    print(f"throughput {data['throughput_per_sec']}/s  ms/verify {data['ms_per_verify']}")
    for c in data["components"]:
        print(f"  {c['name']:30} {c['ms']:7.3f} ms  {c['pct']:5.1f}%")
    print(f"wrote {BENCH/'perf_data.json'} and {BENCH/'perf_report.html'}")


if __name__ == "__main__":
    main()
