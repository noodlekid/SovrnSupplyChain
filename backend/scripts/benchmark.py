"""Throughput / latency / hot-path benchmark for the verifier.

Runs verify_chain() over the corpus (in-process, single core) to measure raw compute
performance and find the hot path. Scalability = this number × stateless replicas.

Usage:
    uv run python -m scripts.benchmark              # throughput + latency
    uv run python -m scripts.benchmark --profile    # + cProfile top functions
    uv run python -m scripts.benchmark --rep 5
"""

from __future__ import annotations

import argparse
import cProfile
import io
import json
import pstats
import time
from pathlib import Path

from app.verify import verify_chain

CORPUS = Path(__file__).resolve().parents[2] / ".kit" / "training_corpus.jsonl"


def load_chains(path: Path) -> list[dict]:
    return [json.loads(l)["chain"] for l in path.open(encoding="utf-8")]


def run(chains: list[dict], rep: int) -> None:
    nodes = sum(len(c["attestations"]) for c in chains)
    print(f"{len(chains)} chains, {nodes} nodes ({nodes/len(chains):.1f}/chain)")
    for c in chains[:50]:  # warm
        verify_chain(c["product_attestation_id"], c["attestations"])
    t = time.perf_counter()
    for _ in range(rep):
        for c in chains:
            verify_chain(c["product_attestation_id"], c["attestations"])
    dt = time.perf_counter() - t
    total = rep * len(chains)
    print(f"throughput: {total/dt:.0f} verifies/sec   latency: {dt/total*1000:.3f} ms/verify   (single core)")


def profile(chains: list[dict]) -> None:
    pr = cProfile.Profile()
    pr.enable()
    for c in chains:
        verify_chain(c["product_attestation_id"], c["attestations"])
    pr.disable()
    s = io.StringIO()
    pstats.Stats(pr, stream=s).sort_stats("tottime").print_stats(10)
    print("\n".join(s.getvalue().splitlines()[:18]))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rep", type=int, default=3)
    ap.add_argument("--profile", action="store_true")
    ap.add_argument("--corpus", type=Path, default=CORPUS)
    args = ap.parse_args()
    chains = load_chains(args.corpus)
    run(chains, args.rep)
    if args.profile:
        print()
        profile(chains)


if __name__ == "__main__":
    main()
