"""Runtime configuration (env-driven). Sidecar URLs unset + in-process stubs."""

from __future__ import annotations

import os
from dataclasses import dataclass

from app.risk import HttpRiskPlugin, RiskPlugin, StubRiskPlugin


@dataclass
class Settings:
    threat_model_url: str | None = os.getenv("THREAT_MODEL_URL") or None
    price_model_url: str | None = os.getenv("PRICE_MODEL_URL") or None
    plugin_timeout: float = float(os.getenv("RISK_PLUGIN_TIMEOUT", "2.0"))
    seed_demo: bool = os.getenv("SEED_DEMO", "1") != "0"


def make_plugin(url: str | None, name: str, timeout: float) -> RiskPlugin:
    return HttpRiskPlugin(url, name=name, timeout=timeout) if url else StubRiskPlugin(name)
