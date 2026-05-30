"""Orchestrate a /verify: build the DAG, detect anomalies, compute %/designation, assemble.

`statistical` is an optional hook (wired in R3): a callable `(Chain) -> list[Anomaly]` for
the learned t4 detector / sidecar. Deterministic checks always run; statistical augments.
"""

from __future__ import annotations

from typing import Callable

from app import compute
from app.checks import detect
from app.graph import Chain
from app.registry import Registry, default_registry
from app.schemas import INTEGRITY_ANOMALY_TYPES, Anomaly, VerifyResponse
from app.statistical import default_detector

StatisticalDetector = Callable[[Chain], list[Anomaly]]
_UNSET = object()


def _dedupe(anomalies: list[Anomaly]) -> list[Anomaly]:
    seen: set[tuple[str, str | None]] = set()
    out: list[Anomaly] = []
    for a in anomalies:
        key = (a.type, a.attestation_id)
        if key not in seen:
            seen.add(key)
            out.append(a)
    return out


def verify_chain(
    product_attestation_id: str,
    attestations: list[dict],
    *,
    registry: Registry = default_registry,
    statistical: StatisticalDetector | None = _UNSET,  # type: ignore[assignment]
) -> VerifyResponse:
    if statistical is _UNSET:
        statistical = default_detector
    chain = Chain(product_attestation_id, attestations)

    anomalies = detect(chain, registry)
    if statistical is not None:
        anomalies += statistical(chain)
    anomalies = _dedupe(anomalies)

    pct, total = compute.canadian_percentage(attestations)
    last_sub = compute.last_substantial_transformation(chain)
    desig = compute.designation(pct, total, last_sub)
    chain_valid = not any(a.type in INTEGRITY_ANOMALY_TYPES for a in anomalies)

    return VerifyResponse(
        product_attestation_id=product_attestation_id,
        canadian_content_percentage=round(pct, 2),
        designation=desig,
        chain_valid=chain_valid,
        anomalies=anomalies,
    )
