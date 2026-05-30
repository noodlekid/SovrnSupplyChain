"""Aggregator: resolve the connection, run the enabled signals, sum weights → score + band.

Defensive — a signal that raises is skipped, never breaking /assess (mirrors the backend's sidecar
discipline). Output is advisory: a score + explainable reasons for a human auditor.
"""

from __future__ import annotations

import hashlib

from . import store
from .geo import ResolvedGeo, hash_ip, resolve
from .schemas import ClientContext, RiskAssessment, RiskReason, SubmissionContext
from .signals import SIGNAL_REGISTRY


def _device_fp(cc: ClientContext) -> str | None:
    parts = [cc.platform or "", cc.timezone or "", ",".join(cc.languages or []), cc.user_agent or ""]
    blob = "|".join(parts)
    if not blob.strip("|"):
        return None
    return "dev:" + hashlib.sha256(blob.encode()).hexdigest()[:16]


def assess(ctx: SubmissionContext, policy) -> RiskAssessment:
    geo: ResolvedGeo = resolve(ctx.server_signals.ip)
    ip_hash = hash_ip(ctx.server_signals.ip)
    device_fp = _device_fp(ctx.client_context)

    # Record this submission, then count distinct identities sharing the IP / device (incl. this one).
    ip_count = store.record_ip_supplier(ip_hash, ctx.claim.supplier_id)
    device_count = store.record_device_supplier(device_fp, ctx.claim.supplier_id)
    env = {"ip_hash": ip_hash, "device_fp": device_fp,
           "ip_supplier_count": ip_count, "device_supplier_count": device_count}

    reasons: list[RiskReason] = []
    for name, fn in SIGNAL_REGISTRY:
        if not policy.enabled(name):
            continue
        try:
            r = fn(ctx, geo, env, policy)
            if r is not None:
                reasons.append(r)
        except Exception:
            continue  # a misbehaving signal never breaks the assessment

    score = min(100, sum(r.weight for r in reasons))
    return RiskAssessment(
        submission_id=ctx.submission_id,
        policy_version=policy.version,
        risk_score=score,
        risk_band=policy.band(score),
        reasons=reasons,
        evidence={
            "ip_hash": ip_hash,
            "geo_country": geo.country,
            "geo_region": geo.region,
            "asn": geo.asn,
            "asn_org": geo.asn_org,
            "network_type": geo.network_type,
            "ip_supplier_count": ip_count,
        },
    )
