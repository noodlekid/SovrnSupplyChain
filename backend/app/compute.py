"""Canadian-content percentage + designation (spec/computation.md, LOCKED).

Flat sum over every attestation (no recursive weighting); attribution by each node's
`performed_in_country`. Designation gated on the last substantial transformation being
in Canada. Percentage is computed on the data present, independent of anomalies.
"""

from __future__ import annotations

from typing import Any

from app.graph import Chain
from app.schemas import TRANSFORMING_ACTIONS, Designation

SUBSTANTIAL_LABOUR_HOURS = 4.0
MADE_THRESHOLD = 51.0
PRODUCT_THRESHOLD = 98.0


def _num(x: Any) -> float:
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def node_cost(att: dict) -> float:
    c = att.get("costs", {}) or {}
    return _num(c.get("material_cad")) + _num(c.get("labour_cost_cad"))


def canadian_percentage(attestations: list[dict]) -> tuple[float, float]:
    """Return (percentage, total_cost). percentage is 0.0 when total == 0."""
    total = 0.0
    canadian = 0.0
    for a in attestations:
        cost = node_cost(a)
        total += cost
        if a.get("performed_in_country") == "CA":
            canadian += cost
    pct = 0.0 if total <= 0 else canadian / total * 100.0
    return pct, total


def is_substantial_transformation(att: dict) -> bool:
    c = att.get("costs", {}) or {}
    return att.get("action_type") in TRANSFORMING_ACTIONS and _num(c.get("labour_hours")) >= SUBSTANTIAL_LABOUR_HOURS


def last_substantial_transformation(chain: Chain) -> dict | None:
    """Qualifying node closest to the product (min parent-hops). Product itself counts."""
    dist = chain.hop_distance_from_product()
    best: dict | None = None
    best_d = None
    for aid, d in dist.items():
        att = chain.by_id[aid]
        if is_substantial_transformation(att) and (best_d is None or d < best_d):
            best, best_d = att, d
    return best


def designation(percentage: float, total: float, last_sub: dict | None) -> Designation:
    if total <= 0 or last_sub is None:
        return Designation.NONE
    if last_sub.get("performed_in_country") != "CA":
        return Designation.NONE
    if percentage >= PRODUCT_THRESHOLD:
        return Designation.PRODUCT_OF_CANADA
    if percentage >= MADE_THRESHOLD:
        return Designation.MADE_IN_CANADA
    return Designation.NONE
