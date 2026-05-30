"""Assemble the VerificationReport — the canonical read model and main entry point.

Ties together: graph build → verification pipeline (deterministic findings) → risk
plugins (ML findings) → cost/designation → trust state → risk aggregation → verdict.
"""

from __future__ import annotations

from datetime import datetime, timezone

from app import cost
from app.adapters.registry import IdentityRegistry
from app.graph import ProvenanceGraph, build_graph
from app.model import Attestation
from app.pipeline import (
    VerifyContext,
    run_pipeline,
    stage_authorization,
    stage_completeness,
    stage_signature,
    stage_tamper,
)
from app.risk import RiskPlugin, StubRiskPlugin, aggregate_risk, decide_verdict, run_price_model
from app.schemas import (
    Finding,
    Provenance,
    ProvenanceEdge,
    ProvenanceNode,
    Quantity,
    VerificationQuery,
    VerificationReport,
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _build_provenance(g: ProvenanceGraph, root: str) -> Provenance:
    reachable = g.reachable_from(root)
    nodes: list[ProvenanceNode] = []
    for h in reachable:
        node = g.nodes[h]
        att = node.attestation
        if att is None:
            continue
        out = att.content.outputs[0] if att.content.outputs else None
        nodes.append(
            ProvenanceNode(
                id=h,
                supplier_id=att.supplier_id,
                product=out.sku if out else None,
                produced_qty=Quantity(amount=out.quantity, unit=out.unit) if out else None,
                step_kind=att.content.step_kind,
                status=node.status,
                country_costs=cost.node_country_costs(att),
            )
        )
    edges = [
        ProvenanceEdge.model_validate(
            {"from": e.consumer, "to": e.consumed,
             "product": e.ref.product,
             "quantity": e.ref.quantity.model_dump() if e.ref.quantity else None}
        )
        for e in g.edges
        if e.consumer in reachable
    ]
    missing = [m for m in g.missing_refs if m in reachable]
    return Provenance(nodes=nodes, edges=edges, missing_refs=missing)


def assemble_report(
    g: ProvenanceGraph,
    root: str,
    *,
    pipeline_findings: list[Finding],
    extra_findings: list[Finding] | None = None,
    query_id: str | None = None,
    now: datetime | None = None,
) -> VerificationReport:
    all_findings = list(pipeline_findings) + list(extra_findings or [])
    cost_summary, designation = cost.analyze(g, root)
    trust_state = cost.compute_trust_state(g, root, all_findings)
    risk_score = aggregate_risk(all_findings)
    verdict = decide_verdict(all_findings, risk_score)
    return VerificationReport(
        query=VerificationQuery(attestation_id=query_id or root),
        designation=designation,
        provenance=_build_provenance(g, root),
        cost_summary=cost_summary,
        findings=all_findings,
        trust_state=trust_state,
        risk_score=risk_score,
        verdict=verdict,
        generated_at=now or _now(),
    )


INGEST_STAGES = [
    ("completeness", stage_completeness),
    ("tamper", stage_tamper),
    ("signature", stage_signature),
    ("authorization", stage_authorization),
]


def ingest_check(
    att: Attestation,
    registry: IdentityRegistry,
    now: datetime | None = None,
    *,
    existing: list[Attestation] | None = None,
) -> list[Finding]:
    """Assess a candidate attestation at submission time.

    With ``existing`` (the already-committed chain) the full pipeline runs so the
    candidate is checked IN CONTEXT — catching a missing/forged input it consumes or
    over-drawing an upstream batch — and only findings about the candidate or the
    inputs it directly consumes are returned (no noise about unrelated nodes). Without
    ``existing`` it falls back to the per-attestation crypto + completeness gate.
    """
    if existing is None:
        g = build_graph([att])
        ctx = VerifyContext(registry=registry, root=att.content_hash, now=now or _now())
        return run_pipeline(g, ctx, pipeline=INGEST_STAGES).all

    g = build_graph([a for a in existing if a.content_hash != att.content_hash] + [att])
    ctx = VerifyContext(registry=registry, root=att.content_hash, now=now or _now())
    sink = run_pipeline(g, ctx)
    relevant = {att.content_hash} | {ref.ref for ref in att.consumes}
    out: list[Finding] = []
    for f in sink.all:
        ids = set(f.subject.attestation_ids)
        if not ids or ids & relevant:  # candidate, its direct inputs, or global (e.g. cycle)
            out.append(f)
    return out


def verify_product(
    attestations: list[Attestation],
    registry: IdentityRegistry,
    root: str,
    *,
    now: datetime | None = None,
    price_plugin: RiskPlugin | None = None,
    threat_findings: list[Finding] | None = None,
    query_id: str | None = None,
) -> VerificationReport:
    """High-level: build graph, run pipeline + price model, assemble the report."""
    g = build_graph(attestations)
    ctx = VerifyContext(registry=registry, root=root, now=now or _now())
    sink = run_pipeline(g, ctx)
    extra = list(threat_findings or [])
    extra += run_price_model(g, root, price_plugin or StubRiskPlugin("price_model"))
    return assemble_report(
        g, root, pipeline_findings=sink.all, extra_findings=extra, query_id=query_id, now=ctx.now
    )
