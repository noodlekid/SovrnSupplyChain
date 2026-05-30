"""Identity registry seam — resolves signer keyids to verified identities + public keys.

The AUTHORITY (government) is the root of trust that admits suppliers and auditors.
At event-day the real registry file/format swaps in behind this interface; the
provisional in-memory implementation below is built from ``Identity`` records.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Iterable, Protocol, runtime_checkable

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from app.adapters.signing import public_key_from_str
from app.schemas import Identity, IdentityStatus, Role


@runtime_checkable
class IdentityRegistry(Protocol):
    def resolve_by_keyid(self, keyid: str) -> Identity | None: ...
    def get(self, identity_id: str) -> Identity | None: ...
    def all(self, role: Role | None = None) -> list[Identity]: ...
    def public_key_for(self, keyid: str) -> Ed25519PublicKey | None: ...
    def is_authorized(self, keyid: str, at: datetime | None = None) -> bool: ...


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


class InMemoryIdentityRegistry:
    """Provisional registry built from a list of ``Identity`` records."""

    def __init__(self, identities: Iterable[Identity] = ()):
        self._by_id: dict[str, Identity] = {}
        self._by_keyid: dict[str, Identity] = {}
        self._pubkey_cache: dict[str, Ed25519PublicKey] = {}
        for ident in identities:
            self.add(ident)

    def add(self, ident: Identity) -> None:
        self._by_id[ident.id] = ident
        self._by_keyid[ident.keyid] = ident

    def resolve_by_keyid(self, keyid: str) -> Identity | None:
        return self._by_keyid.get(keyid)

    def get(self, identity_id: str) -> Identity | None:
        return self._by_id.get(identity_id)

    def all(self, role: Role | None = None) -> list[Identity]:
        return [i for i in self._by_id.values() if role is None or i.role == role]

    def public_key_for(self, keyid: str) -> Ed25519PublicKey | None:
        ident = self._by_keyid.get(keyid)
        if ident is None:
            return None
        if keyid not in self._pubkey_cache:
            try:
                self._pubkey_cache[keyid] = public_key_from_str(ident.public_key)
            except ValueError:
                return None
        return self._pubkey_cache[keyid]

    def is_authorized(self, keyid: str, at: datetime | None = None) -> bool:
        """True iff the key is registered, ACTIVE, and within its validity window at ``at``."""
        ident = self._by_keyid.get(keyid)
        if ident is None or ident.status != IdentityStatus.ACTIVE:
            return False
        if at is None:
            return True
        at = _as_utc(at)
        if ident.valid_from is not None and at < _as_utc(ident.valid_from):
            return False
        if ident.valid_to is not None and at > _as_utc(ident.valid_to):
            return False
        return True
