"""The verification pipeline — ordered, composable stages that ACCUMULATE findings.

No stage throws on bad data; a stage that cannot run on a node records a finding and
moves on. Stages run in dependency order and may read earlier findings/status. This
"accumulate, don't fail-fast" design is what lets the system always return a useful
report — even on adversarial or incomplete chains (the three scored dimensions).

Stages (see plan §2.3):
  1 completeness   2 tamper/canonical   3 signature   4 authorization
  5 structural/DAG 6 temporal           7 replay/reuse 8 mass-balance
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Callable

from app.adapters.canonicalize import Canonicalizer, default_canonicalizer
from app.adapters.registry import IdentityRegistry
from app.adapters.signing import Verifier, b64decode, default_verifier
from app.adapters.wire import canonical_content_bytes, pae_for_envelope
from app.graph import Edge, ProvenanceGraph
from app.schemas import (
    Finding,
    FindingCategory,
    FindingSource,
    FindingSubject,
    NodeStatus,
    Severity,
    StepKind,
)

TRANSFORMATION_STEPS = {StepKind.TRANSFORMATION, StepKind.ASSEMBLY, StepKind.COMPONENT}


@dataclass
class Config:
    time_skew: timedelta = timedelta(hours=24)
    waste_tolerance: Decimal = Decimal("0.01")  # allow 1% over-consumption (rounding/waste)


@dataclass
class VerifyContext:
    registry: IdentityRegistry
    root: str
    canonicalizer: Canonicalizer = default_canonicalizer
    verifier: Verifier = default_verifier
    now: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    config: Config = field(default_factory=Config)


class FindingSink:
    """Creates findings (auto id + stage) and routes them to node/edge/global lists."""

    def __init__(self, graph: ProvenanceGraph) -> None:
        self.graph = graph
        self.all: list[Finding] = []
        self.stage = ""
        self._n = 0

    def emit(
        self,
        *,
        category: FindingCategory,
        source: FindingSource,
        severity: Severity,
        title: str,
        detail: str = "",
        node: str | None = None,
        edge: Edge | None = None,
        supplier_ids: list[str] | None = None,
        product: str | None = None,
        evidence: dict | None = None,
        confidence: float = 1.0,
    ) -> Finding:
        self._n += 1
        att_ids = [node] if node else ([edge.consumer, edge.consumed] if edge else [])
        f = Finding(
            id=f"f_{self._n:04d}",
            category=category,
            source=source,
            severity=severity,
            confidence=confidence,
            title=title,
            detail=detail,
            subject=FindingSubject(
                attestation_ids=att_ids,
                supplier_ids=supplier_ids or [],
                edge=edge.id if edge else None,
                product=product,
            ),
            evidence=evidence or {},
            stage=self.stage,
        )
        if node is not None and node in self.graph.nodes:
            self.graph.nodes[node].findings.append(f)
        elif edge is not None:
            edge.findings.append(f)
        else:
            self.graph.global_findings.append(f)
        self.all.append(f)
        return f


# --------------------------------------------------------------------------- #
# Stages                                                                      #
# --------------------------------------------------------------------------- #
def stage_completeness(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    for h, node in g.nodes.items():
        att = node.attestation
        if att is None:
            continue
        c = att.content
        missing: list[str] = []
        if not c.outputs:
            missing.append("outputs")
        if c.country is None:
            missing.append("country")
        for kind, entries in (("materials", c.materials), ("labour", c.labour)):
            for e in entries:
                if e.amount is None and e.unit_cost is None:
                    missing.append(f"{kind}.amount")
                if e.country is None:
                    missing.append(f"{kind}.country")
        if c.step_kind in TRANSFORMATION_STEPS and c.substantial_transformation is None:
            missing.append("substantial_transformation")
        if missing:
            sink.emit(
                category=FindingCategory.INCOMPLETE_DATA,
                source=FindingSource.COMPLETENESS,
                severity=Severity.LOW if "outputs" not in missing else Severity.MEDIUM,
                title="Attestation is missing fields",
                detail=f"Missing: {', '.join(sorted(set(missing)))}.",
                node=h,
                supplier_ids=[c.supplier_id],
                evidence={"missing": sorted(set(missing))},
                confidence=1.0,
            )


def stage_tamper(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    """Re-canonicalize the parsed content; if it differs from the bytes that were hashed,
    the payload was hand-edited into a non-canonical form."""
    for h, node in g.nodes.items():
        att = node.attestation
        if att is None:
            continue
        try:
            recanon = canonical_content_bytes(att.content, ctx.canonicalizer)
        except Exception:  # pragma: no cover - defensive
            recanon = None
        if recanon is not None and recanon != att.canonical_bytes:
            node.status = NodeStatus.SUSPECT
            sink.emit(
                category=FindingCategory.INTEGRITY_VIOLATION,
                source=FindingSource.CRYPTO,
                severity=Severity.HIGH,
                title="Payload is not in canonical form",
                detail="Re-canonicalizing the content yields different bytes than were signed/hashed.",
                node=h,
                supplier_ids=[att.supplier_id],
            )


def stage_signature(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    for h, node in g.nodes.items():
        att = node.attestation
        if att is None:
            continue
        sigs = att.envelope.signatures
        if not sigs:
            node.status = NodeStatus.SUSPECT
            sink.emit(category=FindingCategory.INTEGRITY_VIOLATION, source=FindingSource.CRYPTO,
                      severity=Severity.CRITICAL, title="Attestation is unsigned",
                      node=h, supplier_ids=[att.supplier_id])
            continue
        message = pae_for_envelope(att.envelope)
        verified_any = False
        for sig in sigs:
            pubkey = ctx.registry.public_key_for(sig.keyid)
            if pubkey is None:
                node.status = NodeStatus.SUSPECT
                sink.emit(
                    category=FindingCategory.UNKNOWN_SIGNER, source=FindingSource.CRYPTO,
                    severity=Severity.CRITICAL, title="Signer is not in the supplier registry",
                    detail=f"keyid {sig.keyid} is unknown to the registry.",
                    node=h, supplier_ids=[att.supplier_id], evidence={"keyid": sig.keyid},
                )
                continue
            if ctx.verifier.verify(message, b64decode(sig.sig), pubkey):
                verified_any = True
            else:
                node.status = NodeStatus.SUSPECT
                sink.emit(
                    category=FindingCategory.INTEGRITY_VIOLATION, source=FindingSource.CRYPTO,
                    severity=Severity.CRITICAL, title="Signature does not verify",
                    detail="Content was altered after signing, or the signature is forged.",
                    node=h, supplier_ids=[att.supplier_id], evidence={"keyid": sig.keyid},
                )
        if verified_any and node.status != NodeStatus.SUSPECT:
            node.status = NodeStatus.VERIFIED


def stage_authorization(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    """Key must be ACTIVE and valid at signing time (catches rotated/revoked/back-dated)."""
    for h, node in g.nodes.items():
        att = node.attestation
        if att is None or node.status == NodeStatus.SUSPECT:
            continue
        for sig in att.envelope.signatures:
            ident = ctx.registry.resolve_by_keyid(sig.keyid)
            if ident is None:
                continue  # already reported by stage_signature
            if not ctx.registry.is_authorized(sig.keyid, att.content.signed_at):
                node.status = NodeStatus.SUSPECT
                sink.emit(
                    category=FindingCategory.UNKNOWN_SIGNER, source=FindingSource.CRYPTO,
                    severity=Severity.HIGH, title="Signing key not authorized at signing time",
                    detail=f"Key status={ident.status.value}; signed_at={att.content.signed_at.isoformat()} "
                           "outside the key's validity window.",
                    node=h, supplier_ids=[att.supplier_id],
                    evidence={"keyid": sig.keyid, "subtype": "key_not_valid_at_signing_time"},
                )


def _find_cycles(g: ProvenanceGraph) -> list[list[str]]:
    WHITE, GRAY, BLACK = 0, 1, 2
    color: dict[str, int] = {}
    cycles: list[list[str]] = []

    def dfs(start: str, path: list[str]) -> None:
        color[start] = GRAY
        path.append(start)
        for e in g.out_edges.get(start, []):
            nxt = e.consumed
            c = color.get(nxt, WHITE)
            if c == WHITE:
                dfs(nxt, path)
            elif c == GRAY and nxt in path:
                cycles.append(path[path.index(nxt):] + [nxt])
        path.pop()
        color[start] = BLACK

    for h in g.nodes:
        if color.get(h, WHITE) == WHITE:
            dfs(h, [])
    return cycles


def stage_structural(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    # missing references (phantom nodes)
    for h in g.missing_refs:
        for edge in g.in_edges.get(h, []):
            consumer = g.nodes.get(edge.consumer)
            sup = [consumer.attestation.supplier_id] if consumer and consumer.attestation else []
            sink.emit(
                category=FindingCategory.MISSING_REFERENCE, source=FindingSource.STRUCTURAL,
                severity=Severity.HIGH, title="References a missing upstream attestation",
                detail=f"Consumed hash {h} was not supplied.",
                edge=edge, supplier_ids=sup, evidence={"missing_ref": h, "product": edge.ref.product},
            )
    # cycles
    seen_cycles: set[tuple[str, ...]] = set()
    for cyc in _find_cycles(g):
        key = tuple(sorted(set(cyc)))
        if key in seen_cycles:
            continue
        seen_cycles.add(key)
        sink.emit(
            category=FindingCategory.CYCLE, source=FindingSource.STRUCTURAL,
            severity=Severity.CRITICAL, title="Cycle in the chain of custody",
            detail="A → … → A: an attestation transitively consumes itself (impossible).",
            evidence={"cycle": [c[:18] for c in cyc]},
        )


def stage_temporal(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    skew = ctx.config.time_skew
    for edge in g.edges:
        consumer = g.nodes.get(edge.consumer)
        consumed = g.nodes.get(edge.consumed)
        if not (consumer and consumed and consumer.attestation and consumed.attestation):
            continue
        t_consumer = consumer.attestation.content.signed_at
        t_consumed = consumed.attestation.content.signed_at
        if t_consumer + skew < t_consumed:
            sink.emit(
                category=FindingCategory.IMPOSSIBLE_ORDERING, source=FindingSource.STRUCTURAL,
                severity=Severity.HIGH, title="Consumed an attestation signed later in time",
                detail=f"Consumer signed {t_consumer.isoformat()} but input signed {t_consumed.isoformat()}.",
                edge=edge,
                evidence={"consumer_signed_at": t_consumer.isoformat(), "consumed_signed_at": t_consumed.isoformat()},
            )
    # future timestamps
    horizon = ctx.now + skew
    for h, node in g.nodes.items():
        if node.attestation and node.attestation.content.signed_at > horizon:
            sink.emit(
                category=FindingCategory.IMPOSSIBLE_ORDERING, source=FindingSource.STRUCTURAL,
                severity=Severity.MEDIUM, title="Attestation signed in the future",
                node=h, evidence={"signed_at": node.attestation.content.signed_at.isoformat()},
            )


def stage_replay(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    """Semantic reference mismatch: consuming a product the upstream never produced."""
    for edge in g.edges:
        consumed = g.nodes.get(edge.consumed)
        if not (consumed and consumed.attestation):
            continue
        produced_skus = {o.sku for o in consumed.attestation.content.outputs}
        if produced_skus and edge.ref.product not in produced_skus:
            sink.emit(
                category=FindingCategory.REPLAY, source=FindingSource.CRYPTO,
                severity=Severity.MEDIUM, title="Reference product does not match upstream output",
                detail=f"Edge expects '{edge.ref.product}' but upstream produced {sorted(produced_skus)}.",
                edge=edge, evidence={"expected": edge.ref.product, "produced": sorted(produced_skus)},
            )


def stage_mass_balance(g: ProvenanceGraph, ctx: VerifyContext, sink: FindingSink) -> None:
    waste = ctx.config.waste_tolerance
    # demand[(consumed_hash, product)] -> (total_qty, unit, [edges])
    demand: dict[tuple[str, str], list] = {}
    for edge in g.edges:
        q = edge.ref.quantity
        if q is None or q.amount is None:
            continue
        key = (edge.consumed, edge.ref.product)
        if key not in demand:
            demand[key] = [Decimal("0"), q.unit, []]
        agg = demand[key]
        if q.unit != agg[1]:
            sink.emit(
                category=FindingCategory.UNIT_MISMATCH, source=FindingSource.MASS_BALANCE,
                severity=Severity.MEDIUM, title="Inconsistent units consuming the same product",
                edge=edge, evidence={"unit_a": agg[1], "unit_b": q.unit},
            )
            continue
        agg[0] += q.amount
        agg[2].append(edge)

    for (consumed_hash, product), (consumed_qty, unit, edges) in demand.items():
        node = g.nodes.get(consumed_hash)
        if not (node and node.attestation):
            continue  # missing ref already flagged
        outputs = [o for o in node.attestation.content.outputs if o.sku == product]
        if not outputs:
            continue  # semantic mismatch already flagged by stage_replay
        if any(o.unit != unit for o in outputs):
            sink.emit(category=FindingCategory.UNIT_MISMATCH, source=FindingSource.MASS_BALANCE,
                      severity=Severity.MEDIUM, title="Consumed unit differs from produced unit",
                      node=consumed_hash, evidence={"consumed_unit": unit, "produced_units": [o.unit for o in outputs]})
            continue
        produced = sum((o.quantity for o in outputs), Decimal("0"))
        if consumed_qty > produced * (Decimal("1") + waste):
            sink.emit(
                category=FindingCategory.QUANTITY_INCONSISTENCY, source=FindingSource.MASS_BALANCE,
                severity=Severity.HIGH, title="Consumes more than upstream ever produced",
                detail=f"{consumed_qty} {unit} of '{product}' consumed vs {produced} {unit} produced.",
                node=consumed_hash, product=product,
                evidence={"produced": str(produced), "consumed": str(consumed_qty),
                          "overdraw": str(consumed_qty - produced), "unit": unit},
            )


Stage = Callable[[ProvenanceGraph, VerifyContext, FindingSink], None]

DEFAULT_PIPELINE: list[tuple[str, Stage]] = [
    ("completeness", stage_completeness),
    ("tamper", stage_tamper),
    ("signature", stage_signature),
    ("authorization", stage_authorization),
    ("structural", stage_structural),
    ("temporal", stage_temporal),
    ("replay", stage_replay),
    ("mass_balance", stage_mass_balance),
]


def run_pipeline(
    g: ProvenanceGraph, ctx: VerifyContext, pipeline: list[tuple[str, Stage]] | None = None
) -> FindingSink:
    sink = FindingSink(g)
    for name, stage in (pipeline or DEFAULT_PIPELINE):
        sink.stage = name
        stage(g, ctx, sink)
    return sink
