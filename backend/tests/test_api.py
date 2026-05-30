"""HTTP surface via FastAPI TestClient (seeded demo state)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app import state
from app.api import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_openapi_is_31():
    assert client.get("/openapi.json").json()["openapi"] == "3.1.0"


def test_demo_product_verification():
    r = client.get(f"/v1/products/{state.demo_root}/verification")
    assert r.status_code == 200
    body = r.json()
    assert body["designation"]["label"] == "MADE_IN_CANADA"
    assert body["verdict"] == "OK"
    assert body["trust_state"] == "VERIFIED"
    assert len(body["provenance"]["nodes"]) == 6


def test_provenance_and_qr():
    assert client.get(f"/v1/products/{state.demo_root}/provenance").status_code == 200
    assert client.get("/v1/verify", params={"token": state.demo_root}).json()["verdict"] == "OK"


def test_unknown_product_404():
    assert client.get("/v1/products/sha256:nope/verification").status_code == 404


def test_identities():
    suppliers = client.get("/v1/identities", params={"role": "SUPPLIER"}).json()
    assert len(suppliers) >= 1
    one = suppliers[0]
    assert client.get(f"/v1/identities/{one['id']}").json()["id"] == one["id"]
    assert client.get("/v1/identities/nope").status_code == 404


def test_server_sign_then_ingest_roundtrip():
    content = {
        "supplier_id": "supplier:test-co", "signed_at": "2026-03-01T00:00:00Z",
        "step_kind": "RAW_MATERIAL",
        "outputs": [{"sku": "widget", "quantity": "5", "unit": "ea"}],
        "materials": [{"country": "CA", "kind": "MATERIAL", "amount": "50"}],
        "labour": [{"country": "CA", "kind": "LABOUR", "amount": "50"}],
        "country": "CA", "substantial_transformation": False, "consumes": [],
    }
    env = client.post("/v1/attestations:sign", json={"content": content}).json()
    ing = client.post(
        "/v1/attestations",
        json={"envelope": env, "submission_metadata": {"captured": {"ip": "203.0.113.5"}}},
    ).json()
    assert ing["ingest_status"] in ("accepted", "accepted_with_findings")


def _new_content(supplier: str) -> dict:
    return {
        "supplier_id": supplier, "signed_at": "2026-03-01T00:00:00Z", "step_kind": "RAW_MATERIAL",
        "outputs": [{"sku": "widget", "quantity": "5", "unit": "ea"}],
        "materials": [{"country": "CA", "kind": "MATERIAL", "amount": "50"}],
        "labour": [{"country": "CA", "kind": "LABOUR", "amount": "50"}],
        "country": "CA", "substantial_transformation": False, "consumes": [],
    }


def test_assess_is_non_committing():
    env = client.post("/v1/attestations:sign", json={"content": _new_content("supplier:preview-co")}).json()
    a = client.post("/v1/attestations:assess", json={"envelope": env}).json()
    assert a["ingest_status"] in ("accepted", "accepted_with_findings")
    assert a["committed"] is False
    # the dry-run stored nothing → the product is not verifiable
    assert client.get(f"/v1/products/{a['attestation_id']}/verification").status_code == 404


def test_assess_flags_forged_signature_without_storing():
    env = client.post("/v1/attestations:sign", json={"content": _new_content("supplier:preview-bad")}).json()
    sig = env["signatures"][0]["sig"]
    env["signatures"][0]["sig"] = ("B" if sig[0] != "B" else "A") + sig[1:]  # corrupt the signature
    a = client.post("/v1/attestations:assess", json={"envelope": env}).json()
    assert a["ingest_status"] == "rejected"
    assert a["committed"] is False
    assert client.get(f"/v1/products/{a['attestation_id']}/verification").status_code == 404


def test_submit_sets_committed_true():
    env = client.post("/v1/attestations:sign", json={"content": _new_content("supplier:commit-co")}).json()
    r = client.post("/v1/attestations", json={"envelope": env}).json()
    assert r["committed"] is True
    assert client.get(f"/v1/products/{r['attestation_id']}/verification").status_code == 200


def test_malformed_submission_rejected_not_500():
    bad = {"envelope": {"payload_type": "x", "payload": "!!notbase64!!", "signatures": []}}
    r = client.post("/v1/attestations", json=bad)
    assert r.status_code == 200
    assert r.json()["ingest_status"] == "rejected"
