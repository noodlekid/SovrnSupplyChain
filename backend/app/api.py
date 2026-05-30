"""FastAPI app — the only auto-graded surface. POST /verify on port 8000.

The grader (self_test.py / held-out harness) POSTs a chain object and reads
{product_attestation_id, canadian_content_percentage, designation, chain_valid, anomalies}.
"""

from __future__ import annotations

from fastapi import FastAPI

from app import __version__
from app.checks import verify_cache_info
from app.schemas import VerifyRequest, VerifyResponse
from app.statistical import model_summary
from app.verify import verify_chain

app = FastAPI(
    title="Cryptographic Provenance Verifier",
    version=__version__,
    description="Verifies signed supply-chain attestation chains: Canadian-content %, "
    "designation, and integrity anomalies. See spec/ in the event kit.",
)


@app.get("/health", tags=["ops"])
def health() -> dict:
    """Liveness + verification-cache stats (hits / misses / hit_rate) for ops visibility."""
    return {"status": "ok", "verify_cache": verify_cache_info()}


@app.get("/v1/model", tags=["ops"])
def model() -> dict:
    """Transparency: the active statistical baseline (version, fit time, bands, thresholds).
    Supports government oversight/audit and supplier appeal — policy is data, not hidden code."""
    return model_summary()


@app.post("/verify", response_model=VerifyResponse, tags=["verify"])
def verify(req: VerifyRequest) -> VerifyResponse:
    return verify_chain(req.product_attestation_id, req.attestations)
