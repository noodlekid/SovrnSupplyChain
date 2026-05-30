"""Slide-ready PNG charts for the F-35 scale story (browser-free, presentation size).

Framing: one verification = ONE product's Canadian-content chain. The F-35 is the worst-case
single product (300k parts), not a fleet batch. Two charts: (A) per-product latency, (B) portfolio
headroom — an entire program's lifetime certification is a fraction of one server-day.

Every figure derives from the MEASURED baseline (970 supply-chain verifications/sec on one 4-vCPU
container ≈ 24,000 part-checks/sec) plus stated assumptions, so it holds up in a pitch.

Run:  uv run --with matplotlib --directory backend python -m scripts.f35_charts
Out:  bench/f35_product_latency.png , bench/f35_headroom.png
"""

from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter

ROOT = Path(__file__).resolve().parents[2]
BENCH = ROOT / "bench"

# --- measured + assumptions (swap to re-scope) ---
PART_CHECKS_PER_SEC = 24_000     # measured ~24,600 (970 verif/s × 25.4 nodes); modeled conservatively
PARTS_PER_JET = 300_000
CANADA_FLEET = 88                # Canada's F-35 order
GLOBAL_FLEET = 3_000             # ~global program of record
INSTANCE_COST_MONTH = 150        # gov-cloud Canadian-region 4-vCPU, on-demand
SEC_DAY = 86_400
SEC_MONTH = 30 * SEC_DAY

INK = "#0f172a"; BLUE = "#1d4ed8"; RED = "#b91c1c"; GREY = "#cbd5e1"; MUTE = "#64748b"

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 13,
    "axes.edgecolor": "#cbd5e1", "axes.axisbelow": True,
    "figure.dpi": 200, "savefig.dpi": 200,
})


def _bn(v: float) -> str:
    return f"{v/1e9:.2f} B" if v >= 1e9 else f"{v/1e6:.0f} M"


def _secs(s: float) -> str:
    if s < 1:
        return f"{s*1000:.0f} ms"
    if s < 10:
        return f"{s:.2f} s"
    return f"{s:.1f} s"


def _title(fig, text: str) -> None:
    fig.text(0.025, 0.93, text, ha="left", fontsize=17, fontweight="bold", color=INK)


def _footnote(fig, line1: str, line2: str) -> None:
    fig.text(0.025, 0.065, line1, fontsize=9, color=MUTE)
    fig.text(0.025, 0.03, line2, fontsize=9, color=MUTE)


def chart_product_latency() -> Path:
    """Chart A — one verification = one product. Time vs product complexity."""
    products = [("Smartphone\n(~1,000 parts)", 1_000),
                ("Automobile\n(~30,000 parts)", 30_000),
                (f"F-35 fighter jet\n({PARTS_PER_JET:,} parts)", PARTS_PER_JET)]
    secs = [p / PART_CHECKS_PER_SEC for _, p in products]
    labels = [n for n, _ in products]
    colors = [BLUE, BLUE, RED]

    fig, ax = plt.subplots(figsize=(10, 5.6))
    bars = ax.barh(labels, secs, color=colors, height=0.55, zorder=3)
    ax.invert_yaxis()
    ax.grid(axis="x", color="#eef2f7"); ax.grid(axis="y", visible=False)
    for bar, s in zip(bars, secs):
        ax.text(s + max(secs) * 0.012, bar.get_y() + bar.get_height() / 2, _secs(s),
                va="center", fontweight="bold", color=INK, fontsize=13)
    ax.set_xlabel("seconds to verify the product's full provenance chain", color=MUTE)
    ax.set_xlim(0, max(secs) * 1.18)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)

    _title(fig, "Verify any product's provenance in seconds — even the most complex on Earth")
    _footnote(fig,
              "One verification = one product's full Canadian-content chain. Measured: 24,000 part-checks/sec on one 4-vCPU server.",
              "The F-35 (300,000 parts) is the worst case at ~12.5 s; typical products are milliseconds.")
    fig.subplots_adjust(left=0.26, right=0.965, top=0.85, bottom=0.21)
    out = BENCH / "f35_product_latency.png"
    fig.savefig(out, facecolor="white"); plt.close(fig)
    return out


def chart_headroom() -> Path:
    """Chart B — an entire program's lifetime certification vs one server-day of capacity."""
    cap = PART_CHECKS_PER_SEC * SEC_DAY          # ~2.07 B part-checks in one server-day
    canada = CANADA_FLEET * PARTS_PER_JET        # 26.4 M  (all 88 jets, lifetime)
    glob = GLOBAL_FLEET * PARTS_PER_JET          # 900 M   (all ~3,000 jets, lifetime)
    labels = ["One gov-cloud server\n(capacity in ONE day)",
              "Entire GLOBAL F-35 program\n(all ~3,000 jets, ever)",
              "Canada's F-35 program\n(all 88 jets, ever)"]
    vals = [cap, glob, canada]
    colors = [GREY, RED, BLUE]

    fig, ax = plt.subplots(figsize=(10, 5.6))
    bars = ax.barh(labels, vals, color=colors, height=0.6, zorder=3)
    ax.invert_yaxis()
    ax.grid(axis="x", color="#eef2f7"); ax.grid(axis="y", visible=False)
    for bar, v in zip(bars, vals):
        if v >= cap:
            lab = f"{_bn(v)} / day"
        else:
            pct = 100 * v / cap
            ps = f"{pct:.1f}%" if pct < 10 else f"{pct:.0f}%"
            lab = f"{_bn(v)}   ({ps} of one server-day)"
        ax.text(v + cap * 0.012, bar.get_y() + bar.get_height() / 2, lab,
                va="center", fontweight="bold", color=INK, fontsize=11)
    ax.set_xlabel("part-verifications  (program lifetime totals vs one server-day of capacity)", color=MUTE)
    ax.set_xlim(0, cap * 1.42)
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"{x/1e9:.1f}B" if x > 0 else "0"))
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)

    _title(fig, "Certifying an entire F-35 program is a fraction of one server-day")
    _footnote(fig,
              "One server certifies ~6,900 F-35-complexity products/day; the entire program is a fraction of a single server-day.",
              "Scales linearly with the procurement portfolio. Run 3 servers for redundancy (~$450 CAD/mo), not for capacity.")
    fig.subplots_adjust(left=0.30, right=0.965, top=0.85, bottom=0.21)
    out = BENCH / "f35_headroom.png"
    fig.savefig(out, facecolor="white"); plt.close(fig)
    return out


def main() -> None:
    BENCH.mkdir(exist_ok=True)
    cap = PART_CHECKS_PER_SEC * SEC_DAY
    cost_node = INSTANCE_COST_MONTH / (PART_CHECKS_PER_SEC * SEC_MONTH)
    print(f"One F-35 ({PARTS_PER_JET:,} parts): {PARTS_PER_JET/PART_CHECKS_PER_SEC:.1f} s on one server")
    print(f"One server-day = {cap:,.0f} part-checks = {cap/PARTS_PER_JET:,.0f} F-35-equivalents/day")
    print(f"Canada program (88 jets, lifetime) = {100*CANADA_FLEET*PARTS_PER_JET/cap:.2f}% of one server-day")
    print(f"Global program (~3,000 jets, lifetime) = {100*GLOBAL_FLEET*PARTS_PER_JET/cap:.1f}% of one server-day")
    print(f"Cost: Canada program ${cost_node*CANADA_FLEET*PARTS_PER_JET:.2f}, "
          f"global program ${cost_node*GLOBAL_FLEET*PARTS_PER_JET:.2f}")
    for p in (chart_product_latency(), chart_headroom()):
        print("wrote", p)


if __name__ == "__main__":
    main()
