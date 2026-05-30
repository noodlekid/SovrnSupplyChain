"""Export the frozen contracts to ``/contracts`` for teammates.

Run:  ``uv run python scripts/export_contracts.py``  (from the backend/ dir)

Emits:
  * contracts/api.openapi.yaml          — full HTTP surface (OpenAPI 3.1)
  * contracts/<model>.schema.json       — standalone JSON Schemas for the key models
                                          (so non-FastAPI sidecars / clients can use them)

The OpenAPI spec is the source of truth and is generated from the Pydantic models;
this script just materializes it so it can be committed and consumed offline.
"""

from __future__ import annotations

import json
from pathlib import Path

import yaml

from app.api import app
from app.schemas import (
    AttestationContent,
    AttestationSubmission,
    Finding,
    Identity,
    PriceModelInput,
    SignedEnvelope,
    ThreatModelInput,
    VerificationReport,
)

CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "contracts"

STANDALONE_MODELS = {
    "finding": Finding,
    "verification_report": VerificationReport,
    "identity": Identity,
    "attestation_content": AttestationContent,
    "signed_envelope": SignedEnvelope,
    "attestation_submission": AttestationSubmission,
    "threat_model_input": ThreatModelInput,
    "price_model_input": PriceModelInput,
}


def main() -> None:
    CONTRACTS_DIR.mkdir(parents=True, exist_ok=True)

    openapi = app.openapi()
    (CONTRACTS_DIR / "api.openapi.yaml").write_text(
        yaml.safe_dump(openapi, sort_keys=False, allow_unicode=True), encoding="utf-8"
    )
    (CONTRACTS_DIR / "api.openapi.json").write_text(
        json.dumps(openapi, indent=2), encoding="utf-8"
    )

    for name, model in STANDALONE_MODELS.items():
        schema = model.model_json_schema()
        (CONTRACTS_DIR / f"{name}.schema.json").write_text(
            json.dumps(schema, indent=2), encoding="utf-8"
        )

    written = ["api.openapi.yaml", "api.openapi.json"] + [
        f"{n}.schema.json" for n in STANDALONE_MODELS
    ]
    print(f"Wrote {len(written)} contract files to {CONTRACTS_DIR}:")
    for w in written:
        print(f"  - {w}")


if __name__ == "__main__":
    main()
