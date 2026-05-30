"""Synthetic signed attestation DAGs + deliberately corrupted variants.

This is both our pre-event test corpus and the demo seed data. Each scenario returns
a ``Scenario`` carrying the registry, the decoded attestations, the finished-product
root hash, and the anomaly categories / designation we expect — so the test suite and
the scorecard can assert against them.

At event-day we discard these and load the organizers' sample chains, but the same
``Scenario`` shape drives the harness unchanged.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.adapters import wire
from app.adapters.registry import InMemoryIdentityRegistry
from app.adapters.signing import (
    b64encode,
    generate_keypair,
    keyid_for,
    public_key_to_str,
)
from app.model import Attestation
from app.schemas import (
    AttestationContent,
    ConsumedRef,
    CostEntry,
    CostKind,
    DesignationLabel,
    FindingCategory,
    Identity,
    IdentityStatus,
    QuantifiedItem,
    Quantity,
    Role,
    StepKind,
)

T0 = datetime(2026, 1, 10, tzinfo=timezone.utc)  # leaves
T1 = datetime(2026, 2, 10, tzinfo=timezone.utc)  # components
T2 = datetime(2026, 3, 10, tzinfo=timezone.utc)  # final assembly


# --------------------------------------------------------------------------- #
# Small builders                                                              #
# --------------------------------------------------------------------------- #
def mat(country: str | None, amount) -> CostEntry:
    amt = None if amount is None else Decimal(str(amount))
    return CostEntry(country=country, kind=CostKind.MATERIAL, amount=amt)


def lab(country: str | None, amount) -> CostEntry:
    amt = None if amount is None else Decimal(str(amount))
    return CostEntry(country=country, kind=CostKind.LABOUR, amount=amt)


def qty(amount, unit: str) -> Quantity:
    return Quantity(amount=Decimal(str(amount)), unit=unit)


@dataclass
class Scenario:
    name: str
    description: str
    registry: InMemoryIdentityRegistry
    attestations: list[Attestation]
    root: str
    expect_categories: set[FindingCategory] = field(default_factory=set)
    expect_designation: DesignationLabel | None = None


class FixtureLab:
    """Mints suppliers (keypairs + registry identities) and signs attestations."""

    def __init__(self) -> None:
        self.registry = InMemoryIdentityRegistry()
        self._keys: dict[str, tuple] = {}  # supplier_id -> (private_key, keyid)

    def supplier(
        self,
        supplier_id: str,
        country: str = "CA",
        *,
        role: Role = Role.SUPPLIER,
        status: IdentityStatus = IdentityStatus.ACTIVE,
        valid_from: datetime | None = None,
        valid_to: datetime | None = None,
    ) -> str:
        priv, pub = generate_keypair()
        keyid = keyid_for(pub)
        self._keys[supplier_id] = (priv, keyid)
        self.registry.add(
            Identity(
                id=supplier_id,
                role=role,
                display_name=supplier_id,
                jurisdiction=country,
                keyid=keyid,
                public_key=public_key_to_str(pub),
                status=status,
                valid_from=valid_from or datetime(2020, 1, 1, tzinfo=timezone.utc),
                valid_to=valid_to,
                vouched_by="gov:ca-isb",
            )
        )
        return supplier_id

    def issue(
        self,
        supplier_id: str,
        *,
        product: str,
        produced_qty,
        unit: str,
        materials: list[CostEntry],
        labour: list[CostEntry],
        country: str | None,
        step_kind: StepKind,
        consumes: list[tuple[Attestation, object, str]] = (),
        substantial_transformation: bool | None = None,
        signed_at: datetime = T1,
        rogue_key: tuple | None = None,
    ) -> Attestation:
        consumed_refs = [
            ConsumedRef(
                ref=up.content_hash,
                product=up.content.outputs[0].sku if up.content.outputs else "?",
                quantity=qty(amount, u),
            )
            for (up, amount, u) in consumes
        ]
        content = AttestationContent(
            supplier_id=supplier_id,
            signed_at=signed_at,
            step_kind=step_kind,
            outputs=[QuantifiedItem(sku=product, quantity=Decimal(str(produced_qty)), unit=unit)],
            materials=materials,
            labour=labour,
            country=country,
            substantial_transformation=substantial_transformation,
            consumes=consumed_refs,
        )
        priv, keyid = rogue_key if rogue_key else self._keys[supplier_id]
        return wire.build_attestation(content, keyid, priv)


def rogue_key() -> tuple:
    priv, pub = generate_keypair()
    return priv, keyid_for(pub)


# --------------------------------------------------------------------------- #
# Base clean multi-tier chain (a small "drone")                              #
# --------------------------------------------------------------------------- #
def _clean_chain() -> tuple[FixtureLab, list[Attestation], Attestation]:
    lab_ = FixtureLab()
    for s, c in [
        ("supplier:alu-ca", "CA"),
        ("supplier:fabric-ca", "CA"),
        ("supplier:chip-us", "US"),
        ("supplier:housing-ca", "CA"),
        ("supplier:canopy-ca", "CA"),
        ("supplier:acme-aero", "CA"),
    ]:
        lab_.supplier(s, c)

    alu = lab_.issue("supplier:alu-ca", product="aluminum", produced_qty=100, unit="kg",
                     materials=[mat("CA", 500)], labour=[lab("CA", 100)], country="CA",
                     step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    fabric = lab_.issue("supplier:fabric-ca", product="fabric", produced_qty=200, unit="m2",
                        materials=[mat("CA", 300)], labour=[lab("CA", 200)], country="CA",
                        step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    chip = lab_.issue("supplier:chip-us", product="controller-chip", produced_qty=50, unit="ea",
                      materials=[mat("US", 1000)], labour=[lab("US", 400)], country="US",
                      step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)

    housing = lab_.issue("supplier:housing-ca", product="motor-housing", produced_qty=40, unit="ea",
                         materials=[mat("CA", 50)], labour=[lab("CA", 300)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(alu, 80, "kg")], signed_at=T1)
    canopy = lab_.issue("supplier:canopy-ca", product="parachute-canopy", produced_qty=30, unit="ea",
                        materials=[mat("CA", 40)], labour=[lab("CA", 250)], country="CA",
                        step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                        consumes=[(fabric, 120, "m2")], signed_at=T1)

    drone = lab_.issue("supplier:acme-aero", product="drone", produced_qty=10, unit="ea",
                       materials=[mat("CA", 100)], labour=[lab("CA", 500)], country="CA",
                       step_kind=StepKind.ASSEMBLY, substantial_transformation=True,
                       consumes=[(housing, 20, "ea"), (canopy, 10, "ea"), (chip, 10, "ea")], signed_at=T2)

    return lab_, [alu, fabric, chip, housing, canopy, drone], drone


def _tamper(att: Attestation) -> Attestation:
    """Modify the signed content but keep the old signature (post-sign tampering)."""
    content = att.content.model_copy(deep=True)
    if content.labour:
        content.labour[0].amount = Decimal("99999.00")
    elif content.materials:
        content.materials[0].amount = Decimal("99999.00")
    env = att.envelope.model_copy(deep=True)
    env.payload = b64encode(wire.canonical_content_bytes(content))
    return wire.attestation_from_envelope(env)  # hash now ≠ what children reference; sig won't verify


# --------------------------------------------------------------------------- #
# Scenarios                                                                   #
# --------------------------------------------------------------------------- #
def clean() -> Scenario:
    lab_, atts, root = _clean_chain()
    return Scenario(
        "clean", "Valid multi-tier chain; mostly Canadian, one US chip.",
        lab_.registry, atts, root.content_hash,
        expect_categories=set(),
        expect_designation=DesignationLabel.MADE_IN_CANADA,
    )


def tampered() -> Scenario:
    lab_, atts, root = _clean_chain()
    # tamper the canopy (a mid-tier node); replace it in the set
    canopy = next(a for a in atts if a.content.outputs[0].sku == "parachute-canopy")
    atts = [_tamper(a) if a is canopy else a for a in atts]
    return Scenario(
        "tampered", "Canopy attestation modified after signing.",
        lab_.registry, atts, root.content_hash,
        expect_categories={FindingCategory.INTEGRITY_VIOLATION, FindingCategory.MISSING_REFERENCE},
    )


def foreign_signer() -> Scenario:
    lab_ = FixtureLab()
    for s, c in [("supplier:steel-ca", "CA"), ("supplier:acme-aero", "CA")]:
        lab_.supplier(s, c)
    steel = lab_.issue("supplier:steel-ca", product="steel", produced_qty=10, unit="kg",
                       materials=[mat("CA", 100)], labour=[lab("CA", 0)], country="CA",
                       step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    # bracket signed by a key NOT in the registry
    bracket = lab_.issue("supplier:acme-aero", product="bracket", produced_qty=10, unit="ea",
                         materials=[mat("CA", 0)], labour=[lab("CA", 100)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(steel, 10, "kg")], signed_at=T1, rogue_key=rogue_key())
    return Scenario(
        "foreign_signer", "Final attestation signed by a key absent from the registry.",
        lab_.registry, [steel, bracket], bracket.content_hash,
        expect_categories={FindingCategory.UNKNOWN_SIGNER},
    )


def over_consumption() -> Scenario:
    lab_ = FixtureLab()
    for s in ["supplier:fabric-ca", "supplier:canopy-ca"]:
        lab_.supplier(s, "CA")
    fabric = lab_.issue("supplier:fabric-ca", product="fabric", produced_qty=100, unit="m2",
                        materials=[mat("CA", 300)], labour=[lab("CA", 100)], country="CA",
                        step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    # consumes 500 m2 of a 100 m2 batch -> mass-balance violation
    canopy = lab_.issue("supplier:canopy-ca", product="parachute-canopy", produced_qty=30, unit="ea",
                        materials=[mat("CA", 40)], labour=[lab("CA", 250)], country="CA",
                        step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                        consumes=[(fabric, 500, "m2")], signed_at=T1)
    return Scenario(
        "over_consumption", "Chain consumes more fabric than the upstream batch ever produced.",
        lab_.registry, [fabric, canopy], canopy.content_hash,
        expect_categories={FindingCategory.QUANTITY_INCONSISTENCY},
    )


def dangling_ref() -> Scenario:
    lab_ = FixtureLab()
    lab_.supplier("supplier:acme-aero", "CA")
    # references an upstream hash that is not present in the set
    drone = lab_.issue("supplier:acme-aero", product="drone", produced_qty=10, unit="ea",
                       materials=[mat("CA", 100)], labour=[lab("CA", 500)], country="CA",
                       step_kind=StepKind.ASSEMBLY, substantial_transformation=True, signed_at=T2)
    drone.content.consumes.append(
        ConsumedRef(ref="sha256:" + "0" * 64, product="ghost-part", quantity=qty(5, "ea"))
    )
    # re-sign so the (now-dangling) reference is part of the signed content
    priv, keyid = lab_._keys["supplier:acme-aero"]
    resigned = wire.build_attestation(drone.content, keyid, priv)
    return Scenario(
        "dangling_ref", "Finished product references a non-existent upstream attestation.",
        lab_.registry, [resigned], resigned.content_hash,
        expect_categories={FindingCategory.MISSING_REFERENCE},
    )


def impossible_ordering() -> Scenario:
    lab_ = FixtureLab()
    for s in ["supplier:steel-ca", "supplier:acme-aero"]:
        lab_.supplier(s, "CA")
    # parent (steel) signed AFTER the child consumed it
    steel = lab_.issue("supplier:steel-ca", product="steel", produced_qty=10, unit="kg",
                       materials=[mat("CA", 100)], labour=[lab("CA", 0)], country="CA",
                       step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T2)
    bracket = lab_.issue("supplier:acme-aero", product="bracket", produced_qty=10, unit="ea",
                         materials=[mat("CA", 0)], labour=[lab("CA", 100)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(steel, 10, "kg")], signed_at=T0)
    return Scenario(
        "impossible_ordering", "Child consumes an upstream attestation signed later in time.",
        lab_.registry, [steel, bracket], bracket.content_hash,
        expect_categories={FindingCategory.IMPOSSIBLE_ORDERING},
    )


def missing_fields() -> Scenario:
    lab_ = FixtureLab()
    for s in ["supplier:steel-x", "supplier:acme-aero"]:
        lab_.supplier(s, "CA")
    # upstream cost amount + country missing -> uncertainty, not a crash
    steel = lab_.issue("supplier:steel-x", product="steel", produced_qty=10, unit="kg",
                       materials=[mat(None, None)], labour=[lab(None, None)], country=None,
                       step_kind=StepKind.RAW_MATERIAL, substantial_transformation=None, signed_at=T0)
    bracket = lab_.issue("supplier:acme-aero", product="bracket", produced_qty=10, unit="ea",
                         materials=[mat("CA", 0)], labour=[lab("CA", 600)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(steel, 10, "kg")], signed_at=T1)
    return Scenario(
        "missing_fields", "Upstream attestation lacks cost amounts and country.",
        lab_.registry, [steel, bracket], bracket.content_hash,
        expect_categories={FindingCategory.INCOMPLETE_DATA},
        expect_designation=DesignationLabel.INDETERMINATE,
    )


def cycle() -> Scenario:
    """Hand-crafted reference loop. NOTE: a true cycle is cryptographically impossible in
    honest content-addressed data (a node's hash depends on what it consumes), so this is
    a forged/malformed graph that exercises the cycle detector as defense-in-depth."""
    lab_ = FixtureLab()
    lab_.supplier("supplier:loop", "CA")
    a = lab_.issue("supplier:loop", product="part-a", produced_qty=1, unit="ea",
                   materials=[mat("CA", 10)], labour=[lab("CA", 10)], country="CA",
                   step_kind=StepKind.COMPONENT, signed_at=T0)
    b = lab_.issue("supplier:loop", product="part-b", produced_qty=1, unit="ea",
                   materials=[mat("CA", 10)], labour=[lab("CA", 10)], country="CA",
                   step_kind=StepKind.COMPONENT, signed_at=T0)
    # forge mutual references by content hash
    a.content.consumes.append(ConsumedRef(ref=b.content_hash, product="part-b", quantity=qty(1, "ea")))
    b.content.consumes.append(ConsumedRef(ref=a.content_hash, product="part-a", quantity=qty(1, "ea")))
    return Scenario(
        "cycle", "Two attestations reference each other (forged loop).",
        lab_.registry, [a, b], a.content_hash,
        expect_categories={FindingCategory.CYCLE},
    )


# --------------------------------------------------------------------------- #
# Hand-computable cost/designation scenarios (exact percentages)             #
# --------------------------------------------------------------------------- #
def cost_product_of_canada() -> Scenario:
    """100% Canadian, last transformation in CA -> PRODUCT_OF_CANADA."""
    lab_ = FixtureLab()
    for s in ["supplier:steel-ca", "supplier:acme-aero"]:
        lab_.supplier(s, "CA")
    steel = lab_.issue("supplier:steel-ca", product="steel", produced_qty=10, unit="kg",
                       materials=[mat("CA", 100)], labour=[lab("CA", 0)], country="CA",
                       step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    bracket = lab_.issue("supplier:acme-aero", product="bracket", produced_qty=10, unit="ea",
                         materials=[mat("CA", 0)], labour=[lab("CA", 100)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(steel, 10, "kg")], signed_at=T1)
    return Scenario(
        "cost_product_of_canada", "200 total cost, all CA, last transform CA.",
        lab_.registry, [steel, bracket], bracket.content_hash,
        expect_categories=set(), expect_designation=DesignationLabel.PRODUCT_OF_CANADA,
    )


def cost_made_in_canada() -> Scenario:
    """60% Canadian (US$400 steel + CA$600 labour), last transformation CA -> MADE_IN_CANADA."""
    lab_ = FixtureLab()
    for s in ["supplier:steel-us", "supplier:acme-aero"]:
        lab_.supplier(s, "CA")
    steel = lab_.issue("supplier:steel-us", product="steel", produced_qty=10, unit="kg",
                       materials=[mat("US", 400)], labour=[lab("US", 0)], country="US",
                       step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    bracket = lab_.issue("supplier:acme-aero", product="bracket", produced_qty=10, unit="ea",
                         materials=[mat("CA", 0)], labour=[lab("CA", 600)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(steel, 10, "kg")], signed_at=T1)
    return Scenario(
        "cost_made_in_canada", "1000 total cost, 600 CA = 60%, last transform CA.",
        lab_.registry, [steel, bracket], bracket.content_hash,
        expect_categories=set(), expect_designation=DesignationLabel.MADE_IN_CANADA,
    )


def cost_not_qualified() -> Scenario:
    """40% Canadian -> NOT_QUALIFIED (below 51%)."""
    lab_ = FixtureLab()
    for s in ["supplier:steel-us", "supplier:acme-aero"]:
        lab_.supplier(s, "CA")
    steel = lab_.issue("supplier:steel-us", product="steel", produced_qty=10, unit="kg",
                       materials=[mat("US", 600)], labour=[lab("US", 0)], country="US",
                       step_kind=StepKind.RAW_MATERIAL, substantial_transformation=False, signed_at=T0)
    bracket = lab_.issue("supplier:acme-aero", product="bracket", produced_qty=10, unit="ea",
                         materials=[mat("CA", 0)], labour=[lab("CA", 400)], country="CA",
                         step_kind=StepKind.TRANSFORMATION, substantial_transformation=True,
                         consumes=[(steel, 10, "kg")], signed_at=T1)
    return Scenario(
        "cost_not_qualified", "1000 total cost, 400 CA = 40%.",
        lab_.registry, [steel, bracket], bracket.content_hash,
        expect_categories=set(), expect_designation=DesignationLabel.NOT_QUALIFIED,
    )


ALL_SCENARIOS = [
    clean,
    tampered,
    foreign_signer,
    over_consumption,
    dangling_ref,
    impossible_ordering,
    missing_fields,
    cycle,
    cost_product_of_canada,
    cost_made_in_canada,
    cost_not_qualified,
]


def all_scenarios() -> list[Scenario]:
    return [build() for build in ALL_SCENARIOS]
