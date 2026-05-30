"""Slide-ready PNG charts for the F-35 scale story (browser-free, presentation size).

Every figure derives from the MEASURED baseline (970 supply-chain verifications/sec on one
4-vCPU container ≈ 24,000 part-checks/sec) plus stated assumptions, so it holds up in a pitch.

Run:  uv run --with matplotlib --directory backend python -m scripts.f35_charts
Out:  bench/f35_fleet_scaling.png , bench/f35_headroom.png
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


def _title(fig, text: str) -> None:
    fig.text(0.025, 0.93, text, ha="left", fontsize=17, fontweight="bold", color=INK)


def _footnote(fig, line1: str, line2: str) -> None:
    fig.text(0.025, 0.065, line1, fontsize=9, color=MUTE)
    fig.text(0.025, 0.03, line2, fontsize=9, color=MUTE)


def chart_fleet_scaling() -> Path:
    servers = [1, 3, 5, 10, 20]
    fleet_parts = CANADA_FLEET * PARTS_PER_JET
    mins = [fleet_parts / (PART_CHECKS_PER_SEC * n) / 60 for n in servers]

    fig, ax = plt.subplots(figsize=(10, 5.6))
    bars = ax.bar([str(s) for s in servers], mins, color=BLUE, width=0.62, zorder=3)
    ax.grid(axis="y", color="#eef2f7"); ax.grid(axis="x", visible=False)
    for b, m in zip(bars, mins):
        ax.text(b.get_x() + b.get_width() / 2, m + max(mins) * 0.02,
                f"{m:.1f} min", ha="center", va="bottom", fontweight="bold", color=INK, fontsize=12)
    ax.set_xlabel("gov-cloud servers", color=MUTE)
    ax.set_ylabel("minutes to verify the full fleet", color=MUTE)
    ax.set_ylim(0, max(mins) * 1.18)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)

    _title(fig, "Verify Canada's entire F-35 fleet — 88 jets, 26.4 million parts")
    _footnote(fig,
              "Measured: 970 supply-chain verifications/sec (~24,000 part-checks/sec) on one 4-vCPU container.",
              "Linear scaling — double the servers, halve the time. Same code, no redesign.")
    fig.subplots_adjust(left=0.09, right=0.965, top=0.85, bottom=0.21)
    out = BENCH / "f35_fleet_scaling.png"
    fig.savefig(out, facecolor="white"); plt.close(fig)
    return out


def chart_headroom() -> Path:
    cap = PART_CHECKS_PER_SEC * SEC_DAY          # ~2.07 B/day on ONE server
    canada = CANADA_FLEET * PARTS_PER_JET        # 26.4 M
    glob = GLOBAL_FLEET * PARTS_PER_JET          # 900 M
    labels = ["One gov-cloud server\n(daily capacity)",
              "Entire GLOBAL F-35 program\n(~3,000 jets, re-verified daily)",
              "Canada's fleet\n(88 jets, re-verified daily)"]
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
            lab = f"{_bn(v)}   ({ps} of one server)"
        ax.text(v + cap * 0.012, bar.get_y() + bar.get_height() / 2, lab,
                va="center", fontweight="bold", color=INK, fontsize=11)
    ax.set_xlabel("part-verifications per day", color=MUTE)
    ax.set_xlim(0, cap * 1.42)
    ax.xaxis.set_major_formatter(FuncFormatter(lambda x, _: f"{x/1e9:.1f}B" if x > 0 else "0"))
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)

    _title(fig, "Even the global F-35 program fits inside one server's day")
    _footnote(fig,
              "One 4-vCPU gov-cloud server verifies ~2.1 billion parts/day.",
              "Canada ~1%, the entire global program ~43% — on ONE server. Run 3 for redundancy (~$450 CAD/mo), not capacity.")
    fig.subplots_adjust(left=0.30, right=0.965, top=0.85, bottom=0.21)
    out = BENCH / "f35_headroom.png"
    fig.savefig(out, facecolor="white"); plt.close(fig)
    return out


def main() -> None:
    BENCH.mkdir(exist_ok=True)
    cost_node = INSTANCE_COST_MONTH / (PART_CHECKS_PER_SEC * SEC_MONTH)
    print(f"Canada fleet ({CANADA_FLEET*PARTS_PER_JET:,} parts) verify cost: "
          f"${cost_node * CANADA_FLEET * PARTS_PER_JET:.2f}")
    print(f"Global program ({GLOBAL_FLEET*PARTS_PER_JET:,} parts) verify cost: "
          f"${cost_node * GLOBAL_FLEET * PARTS_PER_JET:.2f}")
    for p in (chart_fleet_scaling(), chart_headroom()):
        print("wrote", p)


if __name__ == "__main__":
    main()
