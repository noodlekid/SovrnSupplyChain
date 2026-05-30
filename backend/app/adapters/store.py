"""Attestation store seam — append-only, content-addressed.

Provisional in-memory implementation. Event-day this could become a DB or be fed
directly from the harness's sample data; the engine only needs ``all()`` + ``get()``.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from app.model import Attestation


@runtime_checkable
class AttestationStore(Protocol):
    def put(self, att: Attestation) -> None: ...
    def get(self, content_hash: str) -> Attestation | None: ...
    def all(self) -> list[Attestation]: ...
    def __contains__(self, content_hash: str) -> bool: ...


class InMemoryAttestationStore:
    def __init__(self) -> None:
        self._by_hash: dict[str, Attestation] = {}

    def put(self, att: Attestation) -> None:
        self._by_hash.setdefault(att.content_hash, att)  # content-addressed → idempotent

    def get(self, content_hash: str) -> Attestation | None:
        return self._by_hash.get(content_hash)

    def all(self) -> list[Attestation]:
        return list(self._by_hash.values())

    def __contains__(self, content_hash: str) -> bool:
        return content_hash in self._by_hash
