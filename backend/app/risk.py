"""Risk-plugin integration + risk aggregation + verdict.

The threat-detection and price-fraud models are HTTP sidecars behind one uniform
``RiskPlugin`` interface. They emit the same ``Finding`` shape as the deterministic
checks, so everything merges into one report. Calls are DEFENSIVE: a model that errors
or times out yields a low-severity ``incomplete_data`` finding and never blocks
verification. A ``StubRiskPlugin`` (returns nothing) is the default so the backend runs
standalone.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

import httpx

from app.graph import ProvenanceGraph
from app.schemas import (
    AssessResponse,
    CostEntry,
    Finding,
    FindingCategory,
    FindingSource,
    FindingSubject,
    PriceConsumed,
    PriceModelInput,
    Quantity,
    Severity,
    SubmissionMetadata,
    ThreatModelInput,
    ThreatSubmission,
    Verdict,
)

SEVERITY_WEIGHT = {
    Severity.INFO: 0.0,
    Severity.LOW: 0.2,
    Severity.MEDIUM: 0.4,
    Severity.HIGH: 0.7,
    Severity.CRITICAL: 1.0,
}
HARD_SOURCES = {FindingSource.CRYPTO, FindingSource.STRUCTURAL}


# --------------------------------------------------------------------------- #
# Plugin interface + implementations                                          #
# --------------------------------------------------------------------------- #
@runtime_checkable
class RiskPlugin(Protocol):
    name: str

    def assess(self, payload: dict) -> list[Finding]:
        ...


class StubRiskPlugin:
    """Default no-op plugin so the backend is fully functional without the models."""

    def __init__(self, name: str = "stub") -> None:
        self.name = name

    def assess(self, payload: dict) -> list[Finding]:
        return []


class HttpRiskPlugin:
    """Calls a sidecar's ``POST /assess``. Raises on transport/parse error (caller handles)."""

    def __init__(self, url: str, *, name: str, timeout: float = 2.0) -> None:
        self.url = url.rstrip("/")
        self.name = name
        self.timeout = timeout

    def assess(self, payload: dict) -> list[Finding]:
        resp = httpx.post(f"{self.url}/assess", json=payload, timeout=self.timeout)
        resp.raise_for_status()
        return AssessResponse.model_validate(resp.json()).findings


def _plugin_unavailable(source_label: str, attestation_id: str | None, err: Exception) -> Finding:
    return Finding(
        id=f"f_riskfail_{source_label}",
        category=FindingCategory.INCOMPLETE_DATA,
        source=FindingSource.COMPLETENESS,
        severity=Severity.LOW,
        confidence=1.0,
        title=f"{source_label} risk model unavailable",
        detail=f"{type(err).__name__}: {err}. Verification proceeded without it.",
        subject=FindingSubject(attestation_ids=[attestation_id] if attestation_id else []),
        evidence={"plugin": source_label},
        stage="risk",
    )


# --------------------------------------------------------------------------- #
# Input builders                                                              #
# --------------------------------------------------------------------------- #
def build_threat_input(
    attestation_id: str, supplier_id: str | None, meta: SubmissionMetadata | None,
    *, server_ts=None, prior_submissions_from_ip: int | None = None,
) -> ThreatModelInput:
    cap = meta.captured if (meta and meta.captured) else None
    submission = ThreatSubmission(
        ip=cap.ip if cap else None,
        user_agent=cap.user_agent if cap else None,
        headers=cap.headers if cap else {},
        client_ts=cap.client_ts if cap else None,
        server_ts=server_ts,
        session_id=cap.session_id if cap else None,
        geo_hint=cap.geo_hint if cap else None,
        prior_submissions_from_ip=prior_submissions_from_ip,
    )
    return ThreatModelInput(attestation_id=attestation_id, supplier_id=supplier_id, submission=submission)


def build_price_input(att, g: ProvenanceGraph) -> PriceModelInput:
    c = att.content
    consumed = []
    for ref in c.consumes:
        up = g.nodes.get(ref.ref)
        unit_cost = None
        if up and up.attestation:
            # rough upstream unit cost = total known amount / produced qty
            amts = [e.amount for e in [*up.attestation.content.materials, *up.attestation.content.labour] if e.amount is not None]
            produced = sum((o.quantity for o in up.attestation.content.outputs), 0) or 1
            if amts:
                unit_cost = sum(amts) / produced
        consumed.append(PriceConsumed(ref_id=ref.ref, product=ref.product, quantity=ref.quantity, upstream_unit_cost=unit_cost))
    out = c.outputs[0] if c.outputs else None
    return PriceModelInput(
        attestation_id=att.content_hash,
        product=out.sku if out else None,
        produced_qty=Quantity(amount=out.quantity, unit=out.unit) if out else None,
        materials=list(c.materials),
        labour=list(c.labour),
        consumed=consumed,
    )


# --------------------------------------------------------------------------- #
# Runners                                                                     #
# --------------------------------------------------------------------------- #
def run_threat_model(
    attestation_id: str, supplier_id: str | None, meta: SubmissionMetadata | None, plugin: RiskPlugin,
    **kw,
) -> list[Finding]:
    inp = build_threat_input(attestation_id, supplier_id, meta, **kw)
    try:
        return plugin.assess(inp.model_dump(mode="json"))
    except Exception as err:  # never let a model break ingestion
        return [_plugin_unavailable("threat_model", attestation_id, err)]


def run_price_model(g: ProvenanceGraph, root: str, plugin: RiskPlugin) -> list[Finding]:
    out: list[Finding] = []
    for h in g.reachable_from(root):
        node = g.nodes.get(h)
        if not (node and node.attestation):
            continue
        inp = build_price_input(node.attestation, g)
        try:
            out += plugin.assess(inp.model_dump(mode="json"))
        except Exception as err:
            out.append(_plugin_unavailable("price_model", h, err))
    return out


# --------------------------------------------------------------------------- #
# Aggregation + verdict                                                       #
# --------------------------------------------------------------------------- #
def aggregate_risk(findings: list[Finding]) -> float:
    """Noisy-OR over weighted, confidence-scaled findings. One near-certain critical → ~1."""
    product = 1.0
    for f in findings:
        product *= 1.0 - SEVERITY_WEIGHT.get(f.severity, 0.0) * f.confidence
    return round(1.0 - product, 4)


def decide_verdict(findings: list[Finding], risk_score: float) -> Verdict:
    # hard override: any critical crypto/structural finding forces REJECT
    if any(f.severity == Severity.CRITICAL and f.source in HARD_SOURCES for f in findings):
        return Verdict.REJECT
    if risk_score >= 0.7:
        return Verdict.REJECT
    if risk_score >= 0.3:
        return Verdict.REVIEW
    return Verdict.OK
