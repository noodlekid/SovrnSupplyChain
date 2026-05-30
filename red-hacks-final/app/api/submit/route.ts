// BFF submit endpoint — scores the connection/browser risk of a supplier submission.
//
// The browser posts its captured client_context + a demo connection scenario. This server route
// derives the server-observed signals (IP / Accept-Language) and calls the submission-risk sidecar
// container-to-container, returning the advisory RiskAssessment for the auditor. In production the
// IP would come from the real socket / trusted X-Forwarded-For rather than a demo scenario.

import { NextResponse } from "next/server";

const SUBMISSION_RISK_URL = process.env.SUBMISSION_RISK_URL ?? "http://localhost:8002";

type Scenario = "clean" | "vpn" | "tor" | "sockpuppet";
type ClientContext = {
  timezone?: string | null;
  languages?: string[];
  user_agent?: string | null;
  platform?: string | null;
};

// Demo connection scenarios → seeded server-observed signals (real client IPs are localhost here).
const SCENARIOS: Record<Scenario, { ip: string; accept_language: string; client?: Partial<ClientContext> }> = {
  clean: { ip: "203.0.113.10", accept_language: "en-CA,en;q=0.9" },
  vpn: { ip: "45.83.91.7", accept_language: "ru-RU,ru;q=0.9", client: { timezone: "Europe/Moscow", languages: ["ru-RU", "ru"] } },
  tor: { ip: "185.220.101.5", accept_language: "en-US,en;q=0.9", client: { timezone: "Europe/Berlin", languages: ["en-US"] } },
  sockpuppet: { ip: "198.51.100.23", accept_language: "en-CA,en;q=0.9", client: { timezone: "America/Toronto", languages: ["en-CA"] } },
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const scenario: Scenario = (["clean", "vpn", "tor", "sockpuppet"] as const).includes(body.scenario as Scenario)
    ? (body.scenario as Scenario)
    : "clean";
  const sc = SCENARIOS[scenario];
  const realClient: ClientContext = (body.client_context as ClientContext) ?? {};
  // "clean" uses the REAL captured browser context; attack scenarios use seeded values to demo signals.
  const client_context = { ...realClient, ...(sc.client ?? {}) };

  const payload = {
    submission_id: `sub-${Date.now()}`,
    claim: {
      supplier_id: (body.supplier_id as string) ?? "unknown",
      claimed_country: (body.claimed_country as string) ?? "CA",
    },
    server_signals: { ip: sc.ip, accept_language: sc.accept_language, received_at: new Date().toISOString() },
    client_context,
  };

  try {
    const res = await fetch(`${SUBMISSION_RISK_URL}/assess`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`assess ${res.status}`);
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json(
      { policy_version: "n/a", risk_score: 0, risk_band: "unknown", reasons: [], evidence: {} },
      { status: 200 },
    );
  }
}
