"""Concurrent load test against a running /verify server.

Measures aggregate throughput + latency percentiles under N concurrent clients — the
real-world scalability number (single-core compute × workers × replicas). Stdlib only.

Usage:
    uv run python -m scripts.loadtest http://localhost:8000/verify --concurrency 16 --duration 10
"""

from __future__ import annotations

import argparse
import json
import threading
import time
import urllib.request
from pathlib import Path

SAMPLE = Path(__file__).resolve().parents[1] / "data" / "worked-example" / "recovery_drone_chain.json"


def worker(url: str, body: bytes, stop: float, lat: list[float], count: list[int]) -> None:
    while time.perf_counter() < stop:
        t = time.perf_counter()
        req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                r.read()
            lat.append((time.perf_counter() - t) * 1000)
            count[0] += 1
        except Exception:
            count[1] += 1


def pct(xs: list[float], p: float) -> float:
    if not xs:
        return 0.0
    s = sorted(xs)
    return s[min(len(s) - 1, int(p / 100 * len(s)))]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--concurrency", type=int, default=16)
    ap.add_argument("--duration", type=float, default=10.0)
    ap.add_argument("--chain", type=Path, default=SAMPLE)
    args = ap.parse_args()

    body = args.chain.read_bytes()
    lat: list[float] = []
    count = [0, 0]  # [ok, err]
    stop = time.perf_counter() + args.duration
    threads = [threading.Thread(target=worker, args=(args.url, body, stop, lat, count)) for _ in range(args.concurrency)]
    t0 = time.perf_counter()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    dt = time.perf_counter() - t0

    print(f"concurrency={args.concurrency}  duration={dt:.1f}s  ok={count[0]} err={count[1]}")
    print(f"throughput: {count[0]/dt:.0f} req/sec")
    print(f"latency ms: p50={pct(lat,50):.1f}  p95={pct(lat,95):.1f}  p99={pct(lat,99):.1f}")


if __name__ == "__main__":
    main()
