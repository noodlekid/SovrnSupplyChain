"""Export the verifier contract to ../contracts for the team.

Run:  uv run python -m scripts.export_contracts   (from backend/)

Emits the OpenAPI spec (POST /verify) + standalone JSON Schemas, generated from the
Pydantic models so they can't drift from the backend.
"""

from __future__ import annotations

import json
from pathlib import Path

import yaml

from app.api import app
from app.schemas import Anomaly, Attestation, VerifyRequest, VerifyResponse

CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "contracts"

STANDALONE_MODELS = {
    "verify_request": VerifyRequest,
    "verify_response": VerifyResponse,
    "anomaly": Anomaly,
    "attestation": Attestation,
}


def main() -> None:
    CONTRACTS_DIR.mkdir(parents=True, exist_ok=True)
    openapi = app.openapi()
    (CONTRACTS_DIR / "api.openapi.yaml").write_text(
        yaml.safe_dump(openapi, sort_keys=False, allow_unicode=True), encoding="utf-8"
    )
    (CONTRACTS_DIR / "api.openapi.json").write_text(json.dumps(openapi, indent=2), encoding="utf-8")
    for name, model in STANDALONE_MODELS.items():
        (CONTRACTS_DIR / f"{name}.schema.json").write_text(
            json.dumps(model.model_json_schema(), indent=2), encoding="utf-8"
        )
    written = ["api.openapi.yaml", "api.openapi.json"] + [f"{n}.schema.json" for n in STANDALONE_MODELS]
    print(f"Wrote {len(written)} files to {CONTRACTS_DIR}:")
    for w in written:
        print(f"  - {w}")


if __name__ == "__main__":
    main()
