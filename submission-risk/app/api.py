"""Submission-risk sidecar — connection/browser risk for auditors.

Mirrors the stat-model sidecar shape. Called by the frontend's submit BFF at submission time (NOT by
the scored /verify path). Advisory only: returns a risk score + explainable reasons for human review.
"""

from __future__ import annotations

from fastapi import FastAPI

from app import __version__
from app.config import default_policy
from app.scoring import assess
from app.schemas import RiskAssessment, SubmissionContext

app = FastAPI(
    title="Submission Risk",
    version=__version__,
    description="Auditor-side risk scoring of supplier submissions from connection + browser signals. "
    "Advisory only — never auto-rejects.",
)


@app.get("/health", tags=["ops"])
def health() -> dict:
    return {"status": "ok", "policy_version": default_policy.version}


@app.get("/v1/risk-model", tags=["ops"])
def risk_model() -> dict:
    """Transparency: the active risk policy (bands, weights, enabled signals, guardrails)."""
    return default_policy.summary()


@app.post("/assess", response_model=RiskAssessment, tags=["risk"])
def assess_endpoint(ctx: SubmissionContext) -> RiskAssessment:
    return assess(ctx, default_policy)
