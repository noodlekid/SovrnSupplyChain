"""FastAPI application, the HTTP surface"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Query

from app import __version__, state
from app.adapters import wire
from app.model import Attestation
from app.report import ingest_check, verify_product
from app.risk import HARD_SOURCES, aggregate_risk, run_threat_model
from app.schemas import (
    AttestationSubmission,
    Finding,
    FindingCategory,
    FindingSource,
    FindingSubject,
    Identity,
    IngestResponse,
    MetaResponse,
    Provenance,
    Role,
    Severity,
    SignedEnvelope,
    SignRequest,
    VerificationReport,
)

app = FastAPI(
    title="Cryptographic Provenance Verification Backend",
    version=__version__,
    description=(
        "Verifies cryptographically signed supply-chain attestations, walks the "
        "chain-of-custody DAG, computes Canadian-content designation, and reports "
        "anomalies. See `contracts/` for the frozen team interfaces."
    ),
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


# --------------------------------------------------------------------------- #
# Operational                                                                 #
# --------------------------------------------------------------------------- #
@app.get("/health", tags=["ops"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/meta", response_model=MetaResponse, tags=["ops"])
def meta() -> MetaResponse:
    from app.adapters.canonicalize import default_canonicalizer
    from app.adapters.signing import default_signer

    return MetaResponse(
        canonicalizer=default_canonicalizer.name,
        signer=default_signer.name,
        registry="in-memory-provisional",
    )


# --------------------------------------------------------------------------- #
# Submission (Supplier UI)                                                    #
# --------------------------------------------------------------------------- #
@app.post("/v1/attestations", response_model=IngestResponse, tags=["submission"])
def submit_attestation(body: AttestationSubmission) -> IngestResponse:
    """Assess a client-signed attestation and COMMIT it unless critically invalid."""
    att, resp = _assess(body, _now())
    if att is not None and resp.ingest_status != "rejected":
        state.store.put(att)
        resp.committed = True
    return resp


@app.post("/v1/attestations:assess", response_model=IngestResponse, tags=["submission"])
def assess_attestation(body: AttestationSubmission) -> IngestResponse:
    """Dry-run: run the IDENTICAL assessment but never store. For a 'preview before
    submit' UX — the supplier UI can call this as the form changes, then submit once."""
    _, resp = _assess(body, _now())
    return resp  # committed stays False


def _assess(body: AttestationSubmission, now: datetime) -> tuple[Attestation | None, IngestResponse]:
    """Shared assessment: decode to chain-aware checks + threat model to status (no commit).

    Verifies the candidate's signature + registered signer + key validity, its
    completeness, and — against the already-committed chain — that the inputs it consumes
    exist and aren't over-drawn. Returns the decoded attestation (or None if undecodable)
    and the would-be ingest result; the caller decides whether to store.
    """
    try:
        att = wire.attestation_from_envelope(body.envelope)
    except Exception as err:
        return None, IngestResponse(
            attestation_id="",
            ingest_status="rejected",
            findings=[
                Finding(
                    id="f_decode",
                    category=FindingCategory.INTEGRITY_VIOLATION,
                    source=FindingSource.CRYPTO,
                    severity=Severity.CRITICAL,
                    confidence=1.0,
                    title="Malformed attestation",
                    detail=f"Could not decode the envelope: {type(err).__name__}: {err}",
                    subject=FindingSubject(),
                )
            ],
            risk_score=1.0,
        )

    findings = ingest_check(att, state.registry, now, existing=state.store.all())
    findings += run_threat_model(
        att.content_hash, att.supplier_id, body.submission_metadata, state.threat_plugin, server_ts=now
    )
    risk = aggregate_risk(findings)
    has_critical = any(f.severity == Severity.CRITICAL and f.source in HARD_SOURCES for f in findings)
    status = "rejected" if has_critical else ("accepted_with_findings" if findings else "accepted")
    return att, IngestResponse(
        attestation_id=att.content_hash, ingest_status=status, findings=findings, risk_score=risk
    )


@app.post("/v1/attestations:sign", response_model=SignedEnvelope, tags=["submission"])
def sign_attestation(body: SignRequest) -> SignedEnvelope:
    """Server-side signing fallback (client-side signing is the default, stronger path)."""
    try:
        return state.server_sign(body.content)
    except PermissionError as err:
        raise HTTPException(status_code=409, detail=str(err))


# --------------------------------------------------------------------------- #
# Verification / lookup (Purchaser UI + scoring harness)                      #
# --------------------------------------------------------------------------- #
def _verify(attestation_id: str) -> VerificationReport:
    if attestation_id not in state.store:
        raise HTTPException(status_code=404, detail=f"unknown product: {attestation_id}")
    return verify_product(
        state.store.all(), state.registry, attestation_id,
        price_plugin=state.price_plugin, query_id=attestation_id,
    )


@app.get("/v1/products/{attestation_id}/verification", response_model=VerificationReport, tags=["verification"])
def verify_endpoint(attestation_id: str) -> VerificationReport:
    return _verify(attestation_id)


@app.get("/v1/products/{attestation_id}/provenance", response_model=Provenance, tags=["verification"])
def provenance_endpoint(attestation_id: str) -> Provenance:
    return _verify(attestation_id).provenance


@app.get("/v1/verify", response_model=VerificationReport, tags=["verification"])
def verify_by_token(token: str = Query(description="QR token (the product's content hash).")) -> VerificationReport:
    return _verify(token)


# --------------------------------------------------------------------------- #
# Identity registry (UIs / auditors)                                          #
# --------------------------------------------------------------------------- #
@app.get("/v1/identities", response_model=list[Identity], tags=["identity"])
def list_identities(role: Role | None = Query(default=None)) -> list[Identity]:
    return state.registry.all(role)


@app.get("/v1/identities/{identity_id}", response_model=Identity, tags=["identity"])
def get_identity(identity_id: str) -> Identity:
    ident = state.registry.get(identity_id)
    if ident is None:
        raise HTTPException(status_code=404, detail=f"unknown identity: {identity_id}")
    return ident
