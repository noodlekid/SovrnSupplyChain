"""Wire adapter — encode/sign and decode between the wire format and the internal model.

This is an event-day swap point: when the organizers' attestation schema arrives, the
field mapping here (and ``schemas.AttestationContent``) changes; the rest of the engine,
which consumes ``model.Attestation``, does not.

Encode/sign path (supplier UI default does this in-browser; also used by fixtures and
the server-side ``:sign`` fallback):
    content --canonicalize--> bytes --PAE--> sign --> SignedEnvelope

Decode path (ingest):
    SignedEnvelope --b64decode--> canonical bytes --parse--> Attestation (+ content hash)
Signature verification is NOT done here — that is the pipeline's job (it must run on
adversarial data without short-circuiting).
"""

from __future__ import annotations

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from app.adapters.canonicalize import Canonicalizer, default_canonicalizer
from app.adapters.signing import (
    Signer,
    b64decode,
    b64encode,
    default_signer,
    pae,
)
from app.hashing import digest
from app.model import Attestation
from app.schemas import (
    DEFAULT_PAYLOAD_TYPE,
    AttestationContent,
    Signature,
    SignedEnvelope,
)


def canonical_content_bytes(
    content: AttestationContent, canonicalizer: Canonicalizer = default_canonicalizer
) -> bytes:
    """Deterministic bytes of the signed content (JSON-mode dump → canonicalize)."""
    return canonicalizer.canonicalize(content.model_dump(mode="json"))


def content_hash(
    content: AttestationContent, canonicalizer: Canonicalizer = default_canonicalizer
) -> str:
    return digest(canonical_content_bytes(content, canonicalizer))


def pae_for_envelope(envelope: SignedEnvelope) -> bytes:
    """Recompute the signed PAE bytes from an envelope (for verification)."""
    return pae(envelope.payload_type, b64decode(envelope.payload))


def sign_content(
    content: AttestationContent,
    keyid: str,
    private_key: Ed25519PrivateKey,
    *,
    canonicalizer: Canonicalizer = default_canonicalizer,
    signer: Signer = default_signer,
    payload_type: str = DEFAULT_PAYLOAD_TYPE,
) -> SignedEnvelope:
    """Assemble a DSSE envelope by signing PAE(payload_type, canonical content)."""
    body = canonicalizer.canonicalize(content.model_dump(mode="json"))
    sig = signer.sign(pae(payload_type, body), private_key)
    return SignedEnvelope(
        payload_type=payload_type,
        payload=b64encode(body),
        signatures=[Signature(keyid=keyid, sig=b64encode(sig))],
    )


def build_attestation(
    content: AttestationContent,
    keyid: str,
    private_key: Ed25519PrivateKey,
    *,
    canonicalizer: Canonicalizer = default_canonicalizer,
    signer: Signer = default_signer,
    payload_type: str = DEFAULT_PAYLOAD_TYPE,
) -> Attestation:
    """Sign ``content`` and wrap it as an internal ``Attestation`` (for fixtures/tests)."""
    envelope = sign_content(
        content, keyid, private_key, canonicalizer=canonicalizer, signer=signer, payload_type=payload_type
    )
    body = b64decode(envelope.payload)
    return Attestation(
        content_hash=digest(body),
        content=content,
        envelope=envelope,
        canonical_bytes=body,
    )


def attestation_from_envelope(
    envelope: SignedEnvelope, *, canonicalizer: Canonicalizer = default_canonicalizer
) -> Attestation:
    """Decode an ingested envelope into an internal ``Attestation`` (no sig verify)."""
    body = b64decode(envelope.payload)
    content = AttestationContent.model_validate_json(body)
    return Attestation(
        content_hash=digest(body),
        content=content,
        envelope=envelope,
        canonical_bytes=body,
    )
