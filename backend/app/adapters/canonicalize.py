"""Canonicalization seam.

Turning structure into deterministic bytes is the ONE operation that underpins both
content-addressing (the hash) and signing (what gets signed). It is isolated here so
the organizers' exact canonical-serialization rule swaps in at event-day by replacing
this one class — nothing downstream changes.

Provisional implementation: a deterministic JSON serialization (recursively
sorted keys, compact separators, UTF-8). We canonicalize the *JSON-mode* dump of a
Pydantic model, so ``Decimal``/``datetime`` are already strings — fully deterministic
and round-trippable. This is sufficient pre-event because we control both signer and
verifier; the seam lets us drop in RFC 8785 JCS or the organizers' rule later.
"""

from __future__ import annotations

import json
from typing import Any, Protocol, runtime_checkable


@runtime_checkable
class Canonicalizer(Protocol):
    name: str

    def canonicalize(self, obj: Any) -> bytes:
        """Return deterministic bytes for ``obj`` (a JSON-native value)."""
        ...


class JcsCanonicalizer:
    """Provisional deterministic JSON (sorted keys, compact, UTF-8)."""

    name = "jcs-provisional"

    def canonicalize(self, obj: Any) -> bytes:
        return json.dumps(
            obj,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
            allow_nan=False,
        ).encode("utf-8")


# Default instance used across the backend. Reassign at event-day to swap the rule.
default_canonicalizer: Canonicalizer = JcsCanonicalizer()
