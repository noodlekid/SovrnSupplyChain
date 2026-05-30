"""The verification cache must be a *pure accelerator*: identical results cold vs warm.

This is the score guard for v5 — if the cache ever changed an answer, the anomaly F1 / %
would drift. We assert byte-identical VerifyResponse across a cold pass (cache empty) and a
warm pass (same inputs → served from cache), and that the warm pass actually hit the cache.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.checks import verify_cache_clear, verify_cache_info
from app.verify import verify_chain

BACKEND = Path(__file__).resolve().parent.parent
WORKED = BACKEND / "data" / "worked-example"
CORPUS = BACKEND.parent / ".kit" / "training_corpus.jsonl"


def _dump(resp) -> dict:
    """Full, comparable view of a response (mirrors what the grader reads)."""
    return {
        "product_attestation_id": resp.product_attestation_id,
        "canadian_content_percentage": resp.canadian_content_percentage,
        "designation": resp.designation.value,
        "chain_valid": resp.chain_valid,
        "anomalies": sorted(
            (a.model_dump(exclude_none=True) for a in resp.anomalies),
            key=lambda a: (a["type"], a.get("attestation_id") or ""),
        ),
    }


def _run(chain: dict) -> dict:
    return _dump(verify_chain(chain["product_attestation_id"], chain["attestations"]))


def test_cache_warm_matches_cold_worked_example():
    chain = json.loads((WORKED / "recovery_drone_chain.json").read_text(encoding="utf-8"))

    verify_cache_clear()
    cold = _run(chain)
    after_cold = verify_cache_info()
    warm = _run(chain)
    after_warm = verify_cache_info()

    assert warm == cold, "cache changed the result — NOT a pure accelerator"
    if after_warm["enabled"]:
        assert after_cold["misses"] > 0, "cold pass should have computed real verifies"
        assert after_warm["hits"] > after_cold["hits"], "warm pass should have hit the cache"


@pytest.mark.skipif(not CORPUS.exists(), reason="training corpus (.kit) not present")
def test_cache_warm_matches_cold_corpus():
    chains = [json.loads(line)["chain"] for line in CORPUS.open(encoding="utf-8")]

    verify_cache_clear()
    cold = [_run(c) for c in chains]   # cold: every verify computed
    warm = [_run(c) for c in chains]   # warm: identical inputs → served from cache

    assert warm == cold, "cache changed a result on at least one corpus chain"
    if verify_cache_info()["enabled"]:
        assert verify_cache_info()["hits"] > 0
