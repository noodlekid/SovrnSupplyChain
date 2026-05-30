"""Versioned risk policy — weights/thresholds/bands as DATA (government-tunable), not code.

Exposed at GET /v1/risk-model for oversight/audit, mirroring the backend's /v1/model.
"""

from __future__ import annotations

import json
from pathlib import Path

_PATH = Path(__file__).resolve().parent.parent / "data" / "risk_policy.json"

_DEFAULT_WEIGHTS = {"low": 8, "medium": 20, "high": 34}
_DEFAULT_BANDS = {"low": [0, 29], "medium": [30, 59], "high": [60, 100]}


class Policy:
    def __init__(self, data: dict):
        self.version = data.get("version", "1.0")
        self.updated_at = data.get("updated_at")
        self._weights = data.get("weights", _DEFAULT_WEIGHTS)
        self._bands = data.get("bands", _DEFAULT_BANDS)
        self._signals = data.get("signals", {})

    def weight_for(self, severity: str) -> int:
        return int(self._weights.get(severity, 0))

    def enabled(self, name: str) -> bool:
        return bool(self._signals.get(name, True))

    def band(self, score: int) -> str:
        for name, (lo, hi) in self._bands.items():
            if lo <= score <= hi:
                return name
        return "high"

    def summary(self) -> dict:
        return {
            "version": self.version,
            "updated_at": self.updated_at,
            "bands": self._bands,
            "weights": self._weights,
            "signals": self._signals,
            "guardrails": [
                "advisory only — never auto-reject",
                "precision-first; weights tuned to avoid false accusations",
                "every reason carries a human-readable detail for review/appeal",
                "IP geolocation is local/offline (GeoLite2-ready); raw IPs are hashed, not stored",
            ],
        }


def load_policy() -> Policy:
    try:
        return Policy(json.loads(_PATH.read_text(encoding="utf-8")))
    except FileNotFoundError:
        return Policy({})


default_policy = load_policy()
