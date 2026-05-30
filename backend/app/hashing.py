"""Content-address hashing helpers.

A content hash is formatted ``"<alg>:<hex>"`` (e.g. ``"sha256:9f86d0..."``) so it
carries its algorithm and stays comparable as a plain string across the graph.
"""

from __future__ import annotations

import hashlib

HASH_ALG = "sha256"


def digest(data: bytes) -> str:
    """Content address of raw bytes, e.g. ``"sha256:<hex>"``."""
    return f"{HASH_ALG}:{hashlib.sha256(data).hexdigest()}"
