"""Canadian-content cost computation + designation (the scored core).

Costs roll up through the DAG scaled by consumed/produced, attributed per country and
split material/labour. Missing data is never fatal: unknown countries and missing
amounts widen a percentage INTERVAL, and we report the designation we can defend
(using the worst-case bound for positive claims) plus a confidence and an explanation.

Key outputs:
  * ``canadian_pct`` as an interval [lo, hi] with a point estimate
  * a designation gated on BOTH the cost threshold AND last-substantial-transformation-in-CA
  * a ``trust_state`` orthogonal to the designation (clean math never launders a forged chain)
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal

from app.adapters.transformation import is_substantial_transformation, transformation_country
from app.graph import ProvenanceGraph
from app.schemas import (
    CostSummary,
    Designation,
    DesignationLabel,
    Finding,
    FindingSource,
    Interval,
    LastTransformation,
    NodeStatus,
    Qualifier,
    Severity,
    TrustState,
)

CA = "CA"
PRODUCT_THRESHOLD = 0.98
MADE_THRESHOLD = 0.51


# --------------------------------------------------------------------------- #
# Accumulated cost (one dimension: material or labour)                        #
# --------------------------------------------------------------------------- #
@dataclass
class Dim:
    by_country: dict[str, Decimal] = field(default_factory=dict)  # known amount & country
    unknown_country: Decimal = Decimal("0")  # known magnitude, unknown country
    unknown_amount: Decimal = Decimal("0")   # estimated cap for missing magnitudes

    def add_amount(self, country: str | None, amount: Decimal) -> None:
        if country is None:
            self.unknown_country += amount
        else:
            self.by_country[country] = self.by_country.get(country, Decimal("0")) + amount

    def iadd(self, other: "Dim") -> None:
        for k, v in other.by_country.items():
            self.by_country[k] = self.by_country.get(k, Decimal("0")) + v
        self.unknown_country += other.unknown_country
        self.unknown_amount += other.unknown_amount

    def scaled(self, s: Decimal) -> "Dim":
        return Dim(
            by_country={k: v * s for k, v in self.by_country.items()},
            unknown_country=self.unknown_country * s,
            unknown_amount=self.unknown_amount * s,
        )

    @staticmethod
    def merge(a: "Dim", b: "Dim") -> "Dim":
        out = Dim()
        out.iadd(a)
        out.iadd(b)
        return out


def _interval_and_confidence(dim: Dim) -> tuple[Interval, float, Decimal]:
    ca = dim.by_country.get(CA, Decimal("0"))
    foreign = sum((v for k, v in dim.by_country.items() if k != CA), Decimal("0"))
    uc = dim.unknown_country
    ua = dim.unknown_amount
    denom = ca + foreign + uc + ua
    if denom <= 0:
        return Interval(value=None, lo=0.0, hi=0.0), 0.0, Decimal("0")
    lo = ca / denom                       # worst for CA: all unknowns are foreign
    hi = (ca + uc + ua) / denom           # best for CA: all unknowns are Canadian
    known = ca + foreign
    point = (ca / known) if known > 0 else None
    confidence = float(known / denom)
    return (
        Interval(
            value=float(point) if point is not None else None,
            lo=float(lo),
            hi=float(hi),
        ),
        confidence,
        denom,
    )


# --------------------------------------------------------------------------- #
# Accumulation over the DAG                                                   #
# --------------------------------------------------------------------------- #
def _produced_qty(att, product: str | None = None) -> Decimal:
    outs = att.content.outputs
    if product is not None:
        matched = [o for o in outs if o.sku == product]
        if matched:
            return sum((o.quantity for o in matched), Decimal("0"))
    return sum((o.quantity for o in outs), Decimal("0")) or Decimal("1")


def _effective_amount(entry, produced: Decimal) -> Decimal | None:
    if entry.amount is not None:
        return entry.amount
    if entry.unit_cost is not None:
        return entry.unit_cost * produced
    return None


def _missing_cap(g: ProvenanceGraph, reachable: set[str]) -> Decimal:
    """Per-missing-entry magnitude estimate = mean of known amounts (sibling-bounded,
    so missing data widens the interval without exploding it to infinity)."""
    total = Decimal("0")
    n = 0
    for h in reachable:
        node = g.nodes.get(h)
        if not (node and node.attestation):
            continue
        produced = _produced_qty(node.attestation)
        for entry in [*node.attestation.content.materials, *node.attestation.content.labour]:
            amt = _effective_amount(entry, produced)
            if amt is not None:
                total += amt
                n += 1
    return (total / n) if n else Decimal("0")


def _own(att, cap: Decimal) -> tuple[Dim, Dim]:
    mat, lab = Dim(), Dim()
    produced = _produced_qty(att)
    for entry in att.content.materials:
        amt = _effective_amount(entry, produced)
        if amt is None:
            mat.unknown_amount += cap
        else:
            mat.add_amount(entry.country, amt)
    for entry in att.content.labour:
        amt = _effective_amount(entry, produced)
        if amt is None:
            lab.unknown_amount += cap
        else:
            lab.add_amount(entry.country, amt)
    return mat, lab


def _accumulate(g: ProvenanceGraph, root: str, cap: Decimal) -> tuple[Dim, Dim]:
    memo: dict[str, tuple[Dim, Dim]] = {}
    visiting: set[str] = set()

    def acc(h: str) -> tuple[Dim, Dim]:
        if h in memo:
            return memo[h]
        if h in visiting:  # cycle guard (already flagged structurally)
            return Dim(), Dim()
        visiting.add(h)
        node = g.nodes.get(h)
        if not (node and node.attestation):
            result = (Dim(), Dim())
        else:
            mat, lab = _own(node.attestation, cap)
            for edge in g.out_edges.get(h, []):
                child = g.nodes.get(edge.consumed)
                if not (child and child.attestation):
                    continue
                cmat, clab = acc(edge.consumed)
                q = edge.ref.quantity.amount if edge.ref.quantity else None
                produced = _produced_qty(child.attestation, edge.ref.product)
                s = (q / produced) if (q is not None and produced > 0) else Decimal("1")
                mat.iadd(cmat.scaled(s))
                lab.iadd(clab.scaled(s))
            result = (mat, lab)
        visiting.discard(h)
        memo[h] = result
        return result

    return acc(root)


# --------------------------------------------------------------------------- #
# Last substantial transformation                                             #
# --------------------------------------------------------------------------- #
def _last_transformation(g: ProvenanceGraph, root: str) -> LastTransformation:
    """Root-most node that is a substantial transformation (BFS from the finished product)."""
    seen: set[str] = set()
    queue = [root]
    while queue:
        h = queue.pop(0)
        if h in seen:
            continue
        seen.add(h)
        node = g.nodes.get(h)
        if node and node.attestation and is_substantial_transformation(node.attestation):
            country = transformation_country(node.attestation)
            explicit = node.attestation.content.substantial_transformation is not None
            return LastTransformation(
                att_id=h,
                country=country,
                is_canadian=(country == CA) if country is not None else None,
                confidence=0.9 if explicit and country else (0.5 if country else 0.2),
            )
        queue.extend(e.consumed for e in g.out_edges.get(h, []))
    return LastTransformation(att_id=None, country=None, is_canadian=None, confidence=0.0)


# --------------------------------------------------------------------------- #
# Designation                                                                 #
# --------------------------------------------------------------------------- #
def _designate(combined: Interval, lt: LastTransformation, cost_conf: float) -> Designation:
    lo, hi = combined.lo, combined.hi
    transform_ca = lt.is_canadian  # True / False / None
    reasons: list[str] = []
    qualifier = Qualifier.FIRM
    label: DesignationLabel

    if transform_ca is False:
        label = DesignationLabel.NOT_QUALIFIED
        reasons.append("Last substantial transformation did not occur in Canada.")
    elif hi < MADE_THRESHOLD:
        label = DesignationLabel.NOT_QUALIFIED
        reasons.append(f"Canadian content at most {hi:.0%} — below the 51% threshold.")
    elif lo >= PRODUCT_THRESHOLD:
        label = DesignationLabel.PRODUCT_OF_CANADA
        reasons.append(f"At least {lo:.0%} of direct costs are Canadian (≥98%).")
    elif lo >= MADE_THRESHOLD:
        label = DesignationLabel.MADE_IN_CANADA
        reasons.append(f"At least {lo:.0%} of direct costs are Canadian (≥51%).")
        if hi >= PRODUCT_THRESHOLD:
            reasons.append("May qualify as Product of Canada with complete data.")
    else:
        label = DesignationLabel.INDETERMINATE
        qualifier = Qualifier.TENTATIVE
        reasons.append(f"Canadian content is between {lo:.0%} and {hi:.0%} — straddles a threshold.")

    if label in (DesignationLabel.PRODUCT_OF_CANADA, DesignationLabel.MADE_IN_CANADA):
        if transform_ca is None:
            qualifier = Qualifier.TENTATIVE
            reasons.append("Last substantial transformation could not be verified; based on cost only.")
        else:
            reasons.append("Last substantial transformation occurred in Canada.")

    confidence = min(cost_conf, lt.confidence if lt.att_id else 0.3)
    return Designation(
        label=label,
        qualifier=qualifier,
        canadian_pct=combined,
        material_pct=Interval(value=None, lo=0.0, hi=0.0),  # filled by caller
        labour_pct=Interval(value=None, lo=0.0, hi=0.0),    # filled by caller
        last_transformation=lt,
        confidence=round(confidence, 3),
        reasons=reasons,
    )


# --------------------------------------------------------------------------- #
# Public entry points                                                         #
# --------------------------------------------------------------------------- #
def analyze(g: ProvenanceGraph, root: str) -> tuple[CostSummary, Designation]:
    reachable = g.reachable_from(root)
    cap = _missing_cap(g, reachable)
    mat, lab = _accumulate(g, root, cap)
    combined = Dim.merge(mat, lab)

    combined_iv, combined_conf, total = _interval_and_confidence(combined)
    material_iv, _, _ = _interval_and_confidence(mat)
    labour_iv, _, _ = _interval_and_confidence(lab)

    by_country: dict[str, float] = {}
    if total > 0:
        for c, v in combined.by_country.items():
            by_country[c] = float(v / total)
        unknown = combined.unknown_country + combined.unknown_amount
        if unknown > 0:
            by_country["UNKNOWN"] = float(unknown / total)

    lt = _last_transformation(g, root)
    designation = _designate(combined_iv, lt, combined_conf)
    designation.material_pct = material_iv
    designation.labour_pct = labour_iv

    cost_summary = CostSummary(
        total_direct_cost=total if total > 0 else None,
        canadian_pct=combined_iv,
        material_pct=material_iv,
        labour_pct=labour_iv,
        by_country=by_country,
        confidence=round(combined_conf, 3),
    )
    return cost_summary, designation


def node_country_costs(att) -> dict[str, float]:
    """Per-country share of a single node's OWN direct cost (for graph visualization)."""
    combined = Dim.merge(*_own(att, Decimal("0")))
    total = sum(combined.by_country.values(), Decimal("0")) + combined.unknown_country + combined.unknown_amount
    if total <= 0:
        return {}
    out = {c: float(v / total) for c, v in combined.by_country.items()}
    unknown = combined.unknown_country + combined.unknown_amount
    if unknown > 0:
        out["UNKNOWN"] = float(unknown / total)
    return out


def compute_trust_state(g: ProvenanceGraph, root: str, findings: list[Finding]) -> TrustState:
    """Orthogonal to designation: reflects how much of the chain is cryptographically sound."""
    reachable = g.reachable_from(root)
    hard_sources = {FindingSource.CRYPTO, FindingSource.STRUCTURAL}

    for f in findings:
        if f.severity == Severity.CRITICAL and f.source in hard_sources:
            touched = set(f.subject.attestation_ids)
            if not touched or touched & reachable:
                return TrustState.COMPROMISED

    real_reachable = [h for h in reachable if g.nodes[h].attestation is not None]
    if any(g.nodes[h].status != NodeStatus.VERIFIED for h in real_reachable):
        return TrustState.PARTIALLY_VERIFIED
    if any(m in reachable for m in g.missing_refs):
        return TrustState.PARTIALLY_VERIFIED

    _, conf = _interval_and_confidence(Dim.merge(*_accumulate(g, root, _missing_cap(g, reachable))))[0:2]
    if conf < 0.5:
        return TrustState.INSUFFICIENT_DATA
    return TrustState.VERIFIED
