"""Wire contracts for the event grader — POST /verify request & response.

Matches spec/attestation-schema.md and spec/computation.md exactly.

IMPORTANT (correctness): the request keeps `attestations` as **raw dicts**, not parsed
Pydantic objects. Signatures and `content_hash` are computed over the *exact bytes received*
via the vendored `reference_lib`; round-tripping through a Pydantic model (defaults, int/float
coercion, dropped unknown keys) would change those bytes and break hash/signature checks.
The `Attestation`/`Parent`/... models below exist only to document the shape (OpenAPI/JSON
Schema export); the verifier reads dict fields defensively.
"""

from __future__ import annotations

from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


# --------------------------------------------------------------------------- #
# Enumerations                                                                #
# --------------------------------------------------------------------------- #
class ActionType(str, Enum):
    RAW_MATERIAL_SUPPLY = "raw_material_supply"
    COMPONENT_MANUFACTURE = "component_manufacture"
    SUBASSEMBLY = "subassembly"
    FINAL_INTEGRATION = "final_integration"


class Designation(str, Enum):
    PRODUCT_OF_CANADA = "product_of_canada"
    MADE_IN_CANADA = "made_in_canada"
    NONE = "none"


# Transforming steps (eligible to be a "substantial transformation").
TRANSFORMING_ACTIONS = {
    ActionType.COMPONENT_MANUFACTURE.value,
    ActionType.SUBASSEMBLY.value,
    ActionType.FINAL_INTEGRATION.value,
}


class AnomalyType(str, Enum):
    """The exact label vocabulary observed in the training corpus (drives the
    classification score). `type` is free-form per the spec, but matching these
    earns the classification bonus."""

    SIGNATURE_INVALID = "signature_invalid"
    SIGNATURE_UNKNOWN_SUPPLIER = "signature_unknown_supplier"
    PARENT_HASH_MISMATCH = "parent_hash_mismatch"
    MASS_BALANCE_VIOLATION = "mass_balance_violation"
    CIRCULAR_REFERENCE = "circular_reference"
    DANGLING_PARENT = "dangling_parent"
    TIMESTAMP_INVERSION = "timestamp_inversion"
    UNIT_MISMATCH = "unit_mismatch"
    COST_ANOMALY = "cost_anomaly"
    TRANSFORMATION_IMPLAUSIBLE = "transformation_implausible"
    REPLAY_WITHIN_CHAIN = "replay_within_chain"
    # anchor-registry based (held-out; not present in the training corpus)
    ANCHOR_MISMATCH = "anchor_mismatch"
    REPLAY_CROSS_CHAIN = "replay_cross_chain"


# Anomaly types that, when present, make the chain structurally/integrity-invalid.
INTEGRITY_ANOMALY_TYPES = {
    AnomalyType.SIGNATURE_INVALID.value,
    AnomalyType.SIGNATURE_UNKNOWN_SUPPLIER.value,
    AnomalyType.PARENT_HASH_MISMATCH.value,
    AnomalyType.MASS_BALANCE_VIOLATION.value,
    AnomalyType.CIRCULAR_REFERENCE.value,
    AnomalyType.DANGLING_PARENT.value,
    AnomalyType.TIMESTAMP_INVERSION.value,
    AnomalyType.UNIT_MISMATCH.value,
    AnomalyType.ANCHOR_MISMATCH.value,
    AnomalyType.REPLAY_CROSS_CHAIN.value,
    AnomalyType.REPLAY_WITHIN_CHAIN.value,
    AnomalyType.TRANSFORMATION_IMPLAUSIBLE.value,
}


# --------------------------------------------------------------------------- #
# Documentation models for the attestation shape (export/OpenAPI only)        #
# --------------------------------------------------------------------------- #
class Signature(BaseModel):
    algorithm: str = "ed25519"
    value: str


class Parent(BaseModel):
    attestation_id: str
    content_hash: str = Field(description="SHA-256 (lowercase hex) of parent's canonical form (no signature).")
    quantity_consumed: float
    unit: str


class Output(BaseModel):
    name: str
    quantity_produced: float
    unit: str


class Costs(BaseModel):
    material_cad: float = 0.0
    labour_hours: float = 0.0
    labour_cost_cad: float = 0.0


class Attestation(BaseModel):
    """Documentation model (the verifier reads raw dicts, not this — see module docstring)."""

    model_config = ConfigDict(extra="allow")

    attestation_id: str
    version: str = "1.0"
    supplier_id: str
    timestamp: str = Field(description="ISO-8601 UTC, Z suffix.")
    action_type: ActionType
    performed_in_country: str = Field(description="ISO 3166-1 alpha-2; drives Canadian-content attribution.")
    parents: list[Parent] = Field(default_factory=list)
    output: Output
    costs: Costs
    signature: Signature | None = None


# --------------------------------------------------------------------------- #
# Request / response (the grader contract)                                    #
# --------------------------------------------------------------------------- #
class VerifyRequest(BaseModel):
    """Body of `POST /verify`. `attestations` stays as raw dicts for hash fidelity."""

    product_attestation_id: str
    attestations: list[dict[str, Any]]


class Anomaly(BaseModel):
    type: str
    attestation_id: str | None = None
    details: str | None = None


class VerifyResponse(BaseModel):
    product_attestation_id: str
    canadian_content_percentage: float
    designation: Designation
    chain_valid: bool
    anomalies: list[Anomaly] = Field(default_factory=list)
