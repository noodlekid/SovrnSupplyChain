"""IP intelligence — OFFLINE, swappable.

Resolves a connecting IP to {country, region, asn, network_type} from a local seed table (demo) so
the service needs no license or internet and the demo always shows the right signals. For production
swap the body of `resolve()` for a MaxMind GeoLite2 lookup (read GeoLite2-City + GeoLite2-ASN .mmdb
via the `geoip2` package) — the rest of the service is unchanged. Privacy-by-design: raw IPs are never
stored or returned; only a salted hash + coarse geo leave this module.
"""

from __future__ import annotations

import hashlib
import json
import os
from dataclasses import dataclass
from pathlib import Path

_SEED_PATH = Path(__file__).resolve().parent.parent / "data" / "geo_seed.json"
_SALT = os.environ.get("RISK_IP_SALT", "provenance-demo-salt")


@dataclass
class ResolvedGeo:
    country: str | None
    region: str | None
    asn: int | None
    asn_org: str | None
    network_type: str  # residential | business | hosting | vpn | tor | proxy | unknown


def _load_seed() -> dict:
    try:
        return json.loads(_SEED_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


_SEED = _load_seed()


def hash_ip(ip: str | None) -> str | None:
    """Salted, truncated SHA-256 — enough to correlate submissions without retaining the raw IP."""
    if not ip:
        return None
    return "ip:" + hashlib.sha256((_SALT + "|" + ip).encode()).hexdigest()[:16]


def resolve(ip: str | None) -> ResolvedGeo:
    if ip and ip in _SEED:
        d = _SEED[ip]
        return ResolvedGeo(d.get("country"), d.get("region"), d.get("asn"),
                           d.get("asn_org"), d.get("network_type", "unknown"))
    # Unknown IP → no guess (precision-first). Production: GeoLite2 lookup here.
    return ResolvedGeo(None, None, None, None, "unknown")
