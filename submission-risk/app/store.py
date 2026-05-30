"""Tiny in-memory TTL store for the velocity / device-reuse signals.

Tracks, within a rolling window, how many distinct supplier identities share an IP or a device
fingerprint — the collusion / sockpuppet signal. Keys are hashes (never raw IPs); entries expire.
A per-process store is fine for the demo; production would back this with Redis for cross-replica
visibility (the service stays advisory either way).
"""

from __future__ import annotations

import time
from collections import defaultdict

TTL_SECONDS = 24 * 3600

_ip_suppliers: dict[str, dict[str, float]] = defaultdict(dict)
_device_suppliers: dict[str, dict[str, float]] = defaultdict(dict)


def _prune(seen: dict[str, float], now: float) -> None:
    for k in [k for k, t in seen.items() if now - t > TTL_SECONDS]:
        del seen[k]


def record_ip_supplier(ip_hash: str | None, supplier_id: str) -> int:
    if not ip_hash:
        return 0
    now = time.time()
    _ip_suppliers[ip_hash][supplier_id] = now
    _prune(_ip_suppliers[ip_hash], now)
    return len(_ip_suppliers[ip_hash])


def record_device_supplier(device_fp: str | None, supplier_id: str) -> int:
    if not device_fp:
        return 0
    now = time.time()
    _device_suppliers[device_fp][supplier_id] = now
    _prune(_device_suppliers[device_fp], now)
    return len(_device_suppliers[device_fp])
