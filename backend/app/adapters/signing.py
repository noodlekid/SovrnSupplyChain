"""Signing seam — Ed25519 + DSSE Pre-Authentication Encoding (PAE).

We NEVER sign raw received JSON. We sign ``PAE(payload_type, canonical_payload)``,
where PAE length-prefixes each field so the signature is unambiguous and a signature
over one payload type can't be replayed as another. This sidesteps the entire
"did both sides canonicalize identically?" bug class.

Event-day: the organizers provide a reference Ed25519 library. Only this module
changes — the DSSE envelope wrapper and everything downstream stay put.

Key string formats (provisional, registry-facing):
  * public_key : ``ed25519:<base64url(raw 32 bytes)>``
  * keyid      : ``key:<first 32 hex of sha256(raw pubkey)>``  (thumbprint, the anchor)
"""

from __future__ import annotations

import base64
import hashlib
from typing import Protocol, runtime_checkable

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

PUBKEY_PREFIX = "ed25519:"


# --------------------------------------------------------------------------- #
# base64 helpers (url-safe, unpadded — stable & compact)                      #
# --------------------------------------------------------------------------- #
def b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def b64decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)


# --------------------------------------------------------------------------- #
# DSSE PAE                                                                    #
# --------------------------------------------------------------------------- #
def pae(payload_type: str, payload: bytes) -> bytes:
    """DSSEv1 Pre-Authentication Encoding: the exact bytes that get signed."""
    t = payload_type.encode("utf-8")
    return b" ".join(
        [b"DSSEv1", str(len(t)).encode("ascii"), t, str(len(payload)).encode("ascii"), payload]
    )


# --------------------------------------------------------------------------- #
# Signer / Verifier seam                                                      #
# --------------------------------------------------------------------------- #
@runtime_checkable
class Verifier(Protocol):
    name: str

    def verify(self, message: bytes, signature: bytes, public_key: Ed25519PublicKey) -> bool:
        ...


@runtime_checkable
class Signer(Protocol):
    name: str

    def sign(self, message: bytes, private_key: Ed25519PrivateKey) -> bytes:
        ...


class Ed25519Backend:
    """Both Signer and Verifier via PyCA ``cryptography``."""

    name = "ed25519-dsse"

    def sign(self, message: bytes, private_key: Ed25519PrivateKey) -> bytes:
        return private_key.sign(message)

    def verify(self, message: bytes, signature: bytes, public_key: Ed25519PublicKey) -> bool:
        try:
            public_key.verify(signature, message)
            return True
        except InvalidSignature:
            return False


default_signer: Signer = Ed25519Backend()
default_verifier: Verifier = Ed25519Backend()


# --------------------------------------------------------------------------- #
# Key generation & (de)serialization                                          #
# --------------------------------------------------------------------------- #
def generate_keypair() -> tuple[Ed25519PrivateKey, Ed25519PublicKey]:
    priv = Ed25519PrivateKey.generate()
    return priv, priv.public_key()


def _raw_public_bytes(public_key: Ed25519PublicKey) -> bytes:
    return public_key.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )


def public_key_to_str(public_key: Ed25519PublicKey) -> str:
    return PUBKEY_PREFIX + b64encode(_raw_public_bytes(public_key))


def public_key_from_str(s: str) -> Ed25519PublicKey:
    if not s.startswith(PUBKEY_PREFIX):
        raise ValueError(f"unsupported public key format: {s[:16]!r}")
    raw = b64decode(s[len(PUBKEY_PREFIX) :])
    return Ed25519PublicKey.from_public_bytes(raw)


def private_key_to_str(private_key: Ed25519PrivateKey) -> str:
    """For dev fixtures only — never persist real supplier private keys server-side."""
    raw = private_key.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return "ed25519-sk:" + b64encode(raw)


def private_key_from_str(s: str) -> Ed25519PrivateKey:
    prefix = "ed25519-sk:"
    if not s.startswith(prefix):
        raise ValueError("unsupported private key format")
    return Ed25519PrivateKey.from_private_bytes(b64decode(s[len(prefix) :]))


def keyid_for(public_key: Ed25519PublicKey) -> str:
    """Thumbprint of the public key — the cryptographic identity anchor."""
    digest = hashlib.sha256(_raw_public_bytes(public_key)).hexdigest()
    return "key:" + digest[:32]
