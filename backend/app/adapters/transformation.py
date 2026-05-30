"""Substantial-transformation predicate seam.

"Substantial transformation" = a manufacturing step that changes the form/nature of
the inputs (fabric→parachute, aluminum→housing). The EXACT rule is event-day-defined;
this provisional version is isolated here so it swaps without touching the cost engine.

Provisional rule: explicit ``substantial_transformation`` flag wins; if absent, infer
from a transforming step kind whose output product differs from every consumed input.
"""

from __future__ import annotations

from app.model import Attestation
from app.schemas import StepKind

_TRANSFORMING = {StepKind.TRANSFORMATION, StepKind.ASSEMBLY, StepKind.COMPONENT}


def is_substantial_transformation(att: Attestation) -> bool:
    c = att.content
    if c.substantial_transformation is not None:
        return c.substantial_transformation
    if c.step_kind in _TRANSFORMING:
        produced = {o.sku for o in c.outputs}
        consumed = {r.product for r in c.consumes}
        return bool(produced) and produced != consumed
    return False


def transformation_country(att: Attestation) -> str | None:
    """Where the transformation happened: explicit country, else majority-labour country."""
    c = att.content
    if c.country is not None:
        return c.country
    by_country: dict[str, float] = {}
    for e in c.labour:
        if e.country and e.amount is not None:
            by_country[e.country] = by_country.get(e.country, 0.0) + float(e.amount)
    if not by_country:
        return None
    return max(by_country, key=by_country.get)
