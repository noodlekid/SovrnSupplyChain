"""Internal normalized model — the engine's view of an attestation.

Distinct from the wire schemas in ``schemas.py``: the pipeline, DAG, and cost math
operate on this representation, never on raw JSON. It bundles the parsed content, the
exact canonical bytes that were hashed/signed (kept for re-verification & evidence),
the signed envelope, and the computed content hash (the node's identity in the DAG).
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.hashing import digest
from app.schemas import AttestationContent, ConsumedRef, SignedEnvelope


@dataclass(slots=True)
class Attestation:
    """A parsed, content-addressed attestation."""

    content_hash: str  # "sha256:..." — the node identity; what children reference
    content: AttestationContent
    envelope: SignedEnvelope
    canonical_bytes: bytes = field(repr=False)  # exact bytes that were hashed & signed

    # --- convenience accessors (mirror the signed content) ---------------- #
    @property
    def supplier_id(self) -> str:
        return self.content.supplier_id

    @property
    def consumes(self) -> list[ConsumedRef]:
        return self.content.consumes

    def recompute_hash(self) -> str:
        """Hash of the canonical bytes actually present — used by the tamper check."""
        return digest(self.canonical_bytes)
