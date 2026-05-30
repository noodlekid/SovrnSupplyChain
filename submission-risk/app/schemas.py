"""Contract for the submission-risk sidecar.

Input: a submission context = the supplier's claim + signals the SERVER observed (IP, Accept-Language,
arrival time) + a client_context blob the browser reported. Output: an advisory risk score + a list
of explainable reasons for a human auditor — never an accept/reject.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class Claim(BaseModel):
    supplier_id: str
    claimed_country: str = "CA"  # ISO 3166-1 alpha-2


class ServerSignals(BaseModel):
    """Observed by the server — the client cannot forge these (strong signals)."""
    ip: str | None = None
    accept_language: str | None = None
    received_at: str | None = None  # ISO-8601


class ClientContext(BaseModel):
    """Reported by the browser — attacker-controllable (weak/corroborating signals)."""
    timezone: str | None = None
    languages: list[str] = Field(default_factory=list)
    user_agent: str | None = None
    platform: str | None = None


class SubmissionContext(BaseModel):
    submission_id: str | None = None
    claim: Claim
    server_signals: ServerSignals = Field(default_factory=ServerSignals)
    client_context: ClientContext = Field(default_factory=ClientContext)


class RiskReason(BaseModel):
    tier: str        # "server" | "header" | "client"  (trust tier of the evidence)
    signal: str      # ip_geo | ip_type | locale | timezone | velocity | device
    severity: str    # "low" | "medium" | "high"
    weight: int
    detail: str      # human-readable, for the auditor


class RiskAssessment(BaseModel):
    submission_id: str | None = None
    policy_version: str
    risk_score: int          # 0-100 (sum of reason weights, capped)
    risk_band: str           # low | medium | high
    reasons: list[RiskReason]
    evidence: dict           # coarse, privacy-safe (ip_hash, country, asn, network_type)
