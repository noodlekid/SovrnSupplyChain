"""Crypto seam: content-addressing, DSSE/Ed25519 sign+verify, tamper-evidence."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from app.adapters import wire
from app.adapters.registry import InMemoryIdentityRegistry
from app.adapters.signing import (
    b64decode,
    b64encode,
    default_verifier,
    generate_keypair,
    keyid_for,
    public_key_to_str,
)
from app.schemas import (
    AttestationContent,
    CostEntry,
    CostKind,
    Identity,
    Role,
    StepKind,
)


def _fixture():
    priv, pub = generate_keypair()
    keyid = keyid_for(pub)
    ident = Identity(
        id="supplier:acme", role=Role.SUPPLIER, display_name="Acme", jurisdiction="CA",
        keyid=keyid, public_key=public_key_to_str(pub),
        valid_from=datetime(2020, 1, 1, tzinfo=timezone.utc),
    )
    reg = InMemoryIdentityRegistry([ident])
    content = AttestationContent(
        supplier_id="supplier:acme", signed_at=datetime(2026, 5, 29, tzinfo=timezone.utc),
        step_kind=StepKind.ASSEMBLY,
        materials=[CostEntry(country="CA", kind=CostKind.MATERIAL, amount=Decimal("1200.00"))],
        labour=[CostEntry(country="CA", kind=CostKind.LABOUR, amount=Decimal("800.00"))],
        country="CA", substantial_transformation=True,
    )
    att = wire.build_attestation(content, keyid, priv)
    return reg, keyid, att


def test_sign_verify_roundtrip():
    reg, keyid, att = _fixture()
    msg = wire.pae_for_envelope(att.envelope)
    sig = b64decode(att.envelope.signatures[0].sig)
    assert default_verifier.verify(msg, sig, reg.public_key_for(keyid))


def test_content_hash_is_digest_of_bytes():
    _, _, att = _fixture()
    assert att.content_hash == att.recompute_hash()


def test_decode_roundtrip_and_idempotent_canonicalization():
    _, _, att = _fixture()
    decoded = wire.attestation_from_envelope(att.envelope)
    assert decoded.content_hash == att.content_hash
    assert decoded.supplier_id == "supplier:acme"
    # re-canonicalizing the parsed content reproduces the signed bytes (stage 2 relies on this)
    assert wire.canonical_content_bytes(decoded.content) == att.canonical_bytes


def test_tamper_changes_hash_and_breaks_signature():
    reg, keyid, att = _fixture()
    content_t = att.content.model_copy(deep=True)
    content_t.labour[0].amount = Decimal("99999.00")
    env = att.envelope.model_copy(deep=True)
    env.payload = b64encode(wire.canonical_content_bytes(content_t))
    att_t = wire.attestation_from_envelope(env)
    assert att_t.content_hash != att.content_hash
    msg = wire.pae_for_envelope(env)
    sig = b64decode(att.envelope.signatures[0].sig)
    assert not default_verifier.verify(msg, sig, reg.public_key_for(keyid))


def test_authorization_window():
    reg, keyid, att = _fixture()
    assert reg.is_authorized(keyid, att.content.signed_at) is True
    assert reg.is_authorized("key:does-not-exist") is False
