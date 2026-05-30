"""Pluggable risk signals. Each is a pure function (context, geo, env, policy) -> RiskReason | None;
returning None means "no concern" (the safe default). Severity maps to a policy-tunable weight.
Every reason names the signal and a caveat, for human review — never an automatic rejection.

Trust tiers: server-observed signals (ip_geo, ip_type, velocity) are strong (the client can't forge
them); header/client signals (locale, timezone, device) are weak/corroborating.
"""

from __future__ import annotations

from typing import Callable

from .geo import ResolvedGeo
from .schemas import RiskReason, SubmissionContext


def _reason(policy, tier: str, signal: str, severity: str, detail: str) -> RiskReason:
    return RiskReason(tier=tier, signal=signal, severity=severity,
                      weight=policy.weight_for(severity), detail=detail)


def sig_ip_geo(ctx: SubmissionContext, geo: ResolvedGeo, env: dict, policy) -> RiskReason | None:
    claimed = ctx.claim.claimed_country
    if geo.country and claimed and geo.country != claimed:
        where = geo.country + (f" / {geo.region}" if geo.region else "")
        return _reason(policy, "server", "ip_geo", "high",
                       f"Connecting IP geolocates to {where}, but the supplier claims origin in "
                       f"{claimed}. (Geo from local DB; review for VPN/relay.)")
    return None


def sig_ip_type(ctx: SubmissionContext, geo: ResolvedGeo, env: dict, policy) -> RiskReason | None:
    org = geo.asn_org or (f"AS{geo.asn}" if geo.asn else "unknown network")
    if geo.network_type in ("tor", "proxy"):
        return _reason(policy, "server", "ip_type", "high",
                       f"Connection via {geo.network_type} ({org}) — an anonymizing network, not a "
                       f"business ISP.")
    if geo.network_type in ("hosting", "vpn"):
        return _reason(policy, "server", "ip_type", "medium",
                       f"Connection from a {geo.network_type} provider ({org}), not a residential or "
                       f"business ISP — unusual for a manufacturer.")
    return None


def sig_locale(ctx: SubmissionContext, geo: ResolvedGeo, env: dict, policy) -> RiskReason | None:
    langs: list[str] = []
    if ctx.server_signals.accept_language:
        langs.append(ctx.server_signals.accept_language.lower())
    langs += [s.lower() for s in ctx.client_context.languages]
    if not langs:
        return None
    blob = " ".join(langs)
    if "en" in blob or "fr" in blob:
        return None
    severity = "medium" if (geo.country and geo.country != ctx.claim.claimed_country) else "low"
    return _reason(policy, "header", "locale", severity,
                   f"Browser locale(s) {langs} include no English or French — unusual for a "
                   f"{ctx.claim.claimed_country} supplier (weak signal; many users localize).")


def sig_timezone(ctx: SubmissionContext, geo: ResolvedGeo, env: dict, policy) -> RiskReason | None:
    tz = ctx.client_context.timezone
    if tz and not (tz.startswith("America/") or tz.startswith("Canada/")):
        return _reason(policy, "client", "timezone", "medium",
                       f"Browser timezone {tz} is outside North-American zones expected for a "
                       f"{ctx.claim.claimed_country} supplier (corroborating; spoofable).")
    return None


def sig_velocity(ctx: SubmissionContext, geo: ResolvedGeo, env: dict, policy) -> RiskReason | None:
    n = env.get("ip_supplier_count", 0)
    if n >= 3:
        return _reason(policy, "server", "velocity", "high",
                       f"This IP has submitted for {n} different supplier identities in 24h — "
                       f"possible sockpuppet / collusion.")
    return None


def sig_device(ctx: SubmissionContext, geo: ResolvedGeo, env: dict, policy) -> RiskReason | None:
    n = env.get("device_supplier_count", 0)
    if n >= 3:
        return _reason(policy, "client", "device", "medium",
                       f"This device profile has been used by {n} different supplier identities — "
                       f"possible shared operator.")
    return None


SignalFn = Callable[[SubmissionContext, ResolvedGeo, dict, object], "RiskReason | None"]

SIGNAL_REGISTRY: list[tuple[str, SignalFn]] = [
    ("ip_geo", sig_ip_geo),
    ("ip_type", sig_ip_type),
    ("locale", sig_locale),
    ("timezone", sig_timezone),
    ("velocity", sig_velocity),
    ("device", sig_device),
]
