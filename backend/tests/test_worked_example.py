"""The worked example must reproduce the kit's expected output exactly."""

from __future__ import annotations

import json
from pathlib import Path

from app.verify import verify_chain

DATA = Path(__file__).resolve().parent.parent / "data" / "worked-example"


def _load(name: str) -> dict:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def test_worked_example_matches_expected():
    chain = _load("recovery_drone_chain.json")
    expected = _load("recovery_drone_expected.json")

    resp = verify_chain(chain["product_attestation_id"], chain["attestations"])

    assert resp.product_attestation_id == expected["product_attestation_id"]
    assert abs(resp.canadian_content_percentage - expected["canadian_content_percentage"]) <= 0.05
    assert resp.designation.value == expected["designation"]
    assert resp.chain_valid == expected["chain_valid"]
    assert [a.model_dump(exclude_none=True) for a in resp.anomalies] == expected["anomalies"]
