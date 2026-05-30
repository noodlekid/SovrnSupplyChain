"""Shared contract schemas — the integration backbone for the whole team.

This module is the SINGLE SOURCE OF TRUTH for the JSON shapes exchanged across
the system. Because the backend is FastAPI + Pydantic, these models are exported
automatically to:

  * the live OpenAPI 3.1 spec + Swagger UI at ``/docs`` (and ReDoc at ``/redoc``)
  * ``contracts/*.schema.json`` and ``contracts/api.openapi.yaml`` (see
    ``scripts/export_contracts.py``)

Teammates consume these — DO NOT let other modules redefine these shapes.

Three groups:
  1. Actor identity            (Identity, Role, ...)               — §1.5 of the plan
  2. Attestation wire format   (AttestationContent, SignedEnvelope) — PROVISIONAL, event-day swap
  3. Verification output       (Finding, VerificationReport, ...)   — §1.1/§1.2 of the plan
  4. Risk-plugin I/O           (ThreatModelInput, PriceModelInput)  — §1.4 of the plan

Money & quantities use ``Decimal`` (serialized as JSON strings to preserve
precision). Percentages/ratios use float in [0, 1].
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

CONTRACT_VERSION = "0.1.0"
REPORT_VERSION = "1.0"
DEFAULT_PAYLOAD_TYPE = "application/vnd.provenance.attestation+json; v=0.1"


# --------------------------------------------------------------------------- #
# Enumerations (controlled vocabularies — stable across the team)             #
# --------------------------------------------------------------------------- #
class Severity(str, Enum):
    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class FindingSource(str, Enum):
    CRYPTO = "crypto"
    STRUCTURAL = "structural"
    MASS_BALANCE = "mass_balance"
    COMPLETENESS = "completeness"
    THREAT_MODEL = "threat_model"
    PRICE_MODEL = "price_model"


class FindingCategory(str, Enum):
    # crypto
    INTEGRITY_VIOLATION = "integrity_violation"
    UNKNOWN_SIGNER = "unknown_signer"
    REPLAY = "replay"
    # structural
    MISSING_REFERENCE = "missing_reference"
    CYCLE = "cycle"
    IMPOSSIBLE_ORDERING = "impossible_ordering"
    UNIT_MISMATCH = "unit_mismatch"
    # mass balance
    QUANTITY_INCONSISTENCY = "quantity_inconsistency"
    # data quality
    INCOMPLETE_DATA = "incomplete_data"
    # ML sources (subtypes carried in evidence.subtype)
    SUSPICIOUS_SUBMISSION = "suspicious_submission"
    PRICE_ANOMALY = "price_anomaly"


class StepKind(str, Enum):
    RAW_MATERIAL = "RAW_MATERIAL"
    COMPONENT = "COMPONENT"
    ASSEMBLY = "ASSEMBLY"
    TRANSFORMATION = "TRANSFORMATION"
    PACKAGING = "PACKAGING"
    TRANSPORT = "TRANSPORT"


class CostKind(str, Enum):
    MATERIAL = "MATERIAL"
    LABOUR = "LABOUR"
    OVERHEAD = "OVERHEAD"


class Role(str, Enum):
    SUPPLIER = "SUPPLIER"
    AUDITOR = "AUDITOR"
    AUTHORITY = "AUTHORITY"


class IdentityStatus(str, Enum):
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    REVOKED = "REVOKED"


class DesignationLabel(str, Enum):
    PRODUCT_OF_CANADA = "PRODUCT_OF_CANADA"
    MADE_IN_CANADA = "MADE_IN_CANADA"
    NOT_QUALIFIED = "NOT_QUALIFIED"
    INDETERMINATE = "INDETERMINATE"


class Qualifier(str, Enum):
    FIRM = "FIRM"
    TENTATIVE = "TENTATIVE"


class TrustState(str, Enum):
    VERIFIED = "VERIFIED"
    PARTIALLY_VERIFIED = "PARTIALLY_VERIFIED"
    COMPROMISED = "COMPROMISED"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class Verdict(str, Enum):
    OK = "OK"
    REVIEW = "REVIEW"
    REJECT = "REJECT"


class NodeStatus(str, Enum):
    VERIFIED = "VERIFIED"
    SUSPECT = "SUSPECT"
    UNVERIFIABLE = "UNVERIFIABLE"
    PHANTOM = "PHANTOM"  # referenced by a child but never supplied


# --------------------------------------------------------------------------- #
# Shared value objects                                                        #
# --------------------------------------------------------------------------- #
class Quantity(BaseModel):
    amount: Decimal
    unit: str


class Interval(BaseModel):
    """A ratio in [0, 1] reported as an interval to express uncertainty.

    ``value`` is the best point estimate; ``lo``/``hi`` bound it given missing data.
    """

    value: float | None = None
    lo: float
    hi: float


# --------------------------------------------------------------------------- #
# 1. Actor identity (§1.5)                                                    #
# --------------------------------------------------------------------------- #
class Identity(BaseModel):
    """A supplier, auditor, or the governing authority — anchored to a public key."""

    id: str = Field(description="Stable, namespaced, opaque handle, e.g. 'supplier:acme-aero'.")
    role: Role
    display_name: str
    jurisdiction: str | None = Field(default=None, description="ISO country code of operation.")
    keyid: str = Field(description="Thumbprint of public_key — the cryptographic anchor.")
    public_key: str = Field(description="Ed25519 verifying key (multibase/PEM/hex).")
    status: IdentityStatus = IdentityStatus.ACTIVE
    valid_from: datetime | None = None
    valid_to: datetime | None = None
    vouched_by: str | None = Field(default=None, description="AUTHORITY id that admitted this identity.")


# --------------------------------------------------------------------------- #
# 2. Attestation wire format (PROVISIONAL — swapped for the event-day schema)  #
# --------------------------------------------------------------------------- #
class CostEntry(BaseModel):
    country: str | None = Field(default=None, description="ISO code where this cost occurred; None = UNKNOWN.")
    kind: CostKind
    amount: Decimal | None = Field(default=None, description="Total cost; None = missing (uncertainty).")
    unit_cost: Decimal | None = Field(default=None, description="Per-unit cost (alt. to amount).")


class QuantifiedItem(BaseModel):
    sku: str
    quantity: Decimal
    unit: str


class ConsumedRef(BaseModel):
    """An edge to an upstream attestation: which output, and how much was used."""

    ref: str = Field(description="content_hash of the consumed attestation.")
    product: str = Field(description="SKU/type expected from the upstream output (semantic check).")
    quantity: Quantity = Field(description="How much of that output this step consumed (per-edge usage).")


class AttestationContent(BaseModel):
    """The signed body. Canonicalized → bytes → hashed (content address) → signed.

    Every field here is covered by the signature, including ``consumes`` (so a
    supplier cryptographically commits to exactly which upstream records it used)
    and ``signed_at`` (so timestamps are tamper-evident).
    """

    schema_version: str = "0.1"
    supplier_id: str
    signed_at: datetime
    step_kind: StepKind
    outputs: list[QuantifiedItem] = Field(default_factory=list, description="What this step produced.")
    materials: list[CostEntry] = Field(default_factory=list)
    labour: list[CostEntry] = Field(default_factory=list)
    country: str | None = Field(default=None, description="Where this step's work occurred; None = UNKNOWN.")
    substantial_transformation: bool | None = Field(
        default=None, description="True/False/None(UNKNOWN) — provisional; event-day rule decides."
    )
    consumes: list[ConsumedRef] = Field(default_factory=list, description="Upstream references (DAG edges).")
    nonce: str | None = Field(default=None, description="Optional anti-replay nonce.")


class Signature(BaseModel):
    keyid: str
    sig: str = Field(description="base64(Ed25519 signature over PAE(payload_type, payload)).")


class SignedEnvelope(BaseModel):
    """DSSE-style envelope. ``payload`` is base64(canonical AttestationContent bytes)."""

    payload_type: str = DEFAULT_PAYLOAD_TYPE
    payload: str = Field(description="base64 of the canonical serialized AttestationContent.")
    signatures: list[Signature] = Field(default_factory=list)


# --------------------------------------------------------------------------- #
# Submission I/O                                                              #
# --------------------------------------------------------------------------- #
class CapturedMetadata(BaseModel):
    """Client-reported submission context (for the threat model). Server-observed
    values are added by the backend and trusted over these (anti-spoofing)."""

    ip: str | None = None
    user_agent: str | None = None
    headers: dict[str, str] = Field(default_factory=dict)
    client_ts: datetime | None = None
    session_id: str | None = None
    geo_hint: str | None = None


class SubmissionMetadata(BaseModel):
    captured: CapturedMetadata | None = None


class AttestationSubmission(BaseModel):
    """Body of ``POST /v1/attestations`` (client-signed path)."""

    envelope: SignedEnvelope
    submission_metadata: SubmissionMetadata | None = None


class SignRequest(BaseModel):
    """Body of ``POST /v1/attestations:sign`` — server-side signing fallback."""

    content: AttestationContent


# --------------------------------------------------------------------------- #
# 3. Findings & verification output (§1.1 / §1.2)                             #
# --------------------------------------------------------------------------- #
class FindingSubject(BaseModel):
    attestation_ids: list[str] = Field(default_factory=list)
    supplier_ids: list[str] = Field(default_factory=list)
    edge: str | None = None
    product: str | None = None


class Finding(BaseModel):
    """The universal currency. Deterministic checks AND both ML models emit this."""

    id: str
    category: FindingCategory
    source: FindingSource
    severity: Severity
    confidence: float = Field(ge=0.0, le=1.0, description="1.0≈deterministic; <1 for ML.")
    title: str = Field(description="Human-first; shown in the purchaser UI.")
    detail: str = ""
    subject: FindingSubject = Field(default_factory=FindingSubject)
    evidence: dict[str, Any] = Field(default_factory=dict, description="Free-form; ML raw score → evidence.score.")
    source_version: str | None = None
    stage: str | None = Field(default=None, description="Pipeline stage that emitted this.")


class IngestResponse(BaseModel):
    attestation_id: str
    ingest_status: Literal["accepted", "accepted_with_findings", "rejected"]
    findings: list[Finding] = Field(default_factory=list)
    risk_score: float = 0.0
    committed: bool = Field(
        default=False, description="True if stored. Always False from the dry-run :assess endpoint."
    )


class LastTransformation(BaseModel):
    att_id: str | None = None
    country: str | None = None
    is_canadian: bool | None = None
    confidence: float = 0.0


class Designation(BaseModel):
    label: DesignationLabel
    qualifier: Qualifier = Qualifier.FIRM
    canadian_pct: Interval
    material_pct: Interval
    labour_pct: Interval
    last_transformation: LastTransformation | None = None
    confidence: float = 0.0
    reasons: list[str] = Field(default_factory=list)


class ProvenanceNode(BaseModel):
    id: str
    supplier_id: str | None = None
    product: str | None = None
    produced_qty: Quantity | None = None
    step_kind: StepKind | None = None
    status: NodeStatus = NodeStatus.UNVERIFIABLE
    country_costs: dict[str, float] = Field(
        default_factory=dict, description="Country → share of this node's own direct cost."
    )


class ProvenanceEdge(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_: str = Field(alias="from", description="Consumer attestation id.")
    to: str = Field(description="Consumed attestation id.")
    product: str | None = None
    quantity: Quantity | None = None


class Provenance(BaseModel):
    nodes: list[ProvenanceNode] = Field(default_factory=list)
    edges: list[ProvenanceEdge] = Field(default_factory=list)
    missing_refs: list[str] = Field(default_factory=list)


class CostSummary(BaseModel):
    total_direct_cost: Decimal | None = None
    canadian_pct: Interval
    material_pct: Interval
    labour_pct: Interval
    by_country: dict[str, float] = Field(default_factory=dict, description="Country → share of total direct cost.")
    confidence: float = 0.0


class VerificationQuery(BaseModel):
    attestation_id: str


class VerificationReport(BaseModel):
    """The canonical read model. Purchaser UI and the scoring harness consume this."""

    query: VerificationQuery
    designation: Designation
    provenance: Provenance
    cost_summary: CostSummary
    findings: list[Finding] = Field(default_factory=list)
    trust_state: TrustState
    risk_score: float = 0.0
    verdict: Verdict
    report_version: str = REPORT_VERSION
    generated_at: datetime


# --------------------------------------------------------------------------- #
# 4. Risk-plugin I/O (§1.4) — POST /assess on each sidecar                     #
# --------------------------------------------------------------------------- #
class ThreatSubmission(BaseModel):
    ip: str | None = None
    user_agent: str | None = None
    headers: dict[str, str] = Field(default_factory=dict)
    client_ts: datetime | None = None
    server_ts: datetime | None = None
    session_id: str | None = None
    geo_hint: str | None = None
    prior_submissions_from_ip: int | None = None


class ThreatModelInput(BaseModel):
    attestation_id: str
    supplier_id: str | None = None
    submission: ThreatSubmission


class PriceConsumed(BaseModel):
    ref_id: str
    product: str | None = None
    quantity: Quantity | None = None
    upstream_unit_cost: Decimal | None = None


class PriceContext(BaseModel):
    peer_unit_costs_for_product: list[Decimal] = Field(default_factory=list)


class PriceModelInput(BaseModel):
    attestation_id: str
    product: str | None = None
    produced_qty: Quantity | None = None
    materials: list[CostEntry] = Field(default_factory=list)
    labour: list[CostEntry] = Field(default_factory=list)
    consumed: list[PriceConsumed] = Field(default_factory=list)
    context: PriceContext | None = None


class AssessResponse(BaseModel):
    findings: list[Finding] = Field(default_factory=list)


class MetaResponse(BaseModel):
    contract_version: str = CONTRACT_VERSION
    report_version: str = REPORT_VERSION
    canonicalizer: str
    signer: str
    registry: str
    payload_type: str = DEFAULT_PAYLOAD_TYPE
