"use client";

// Best-effort capture of the browser's weak, corroborating signals (all attacker-spoofable —
// the strong signals are server-observed: IP/ASN, TLS, the real Accept-Language header).
// Never throws; missing fields come back null so a submission is never blocked by capture.

export type ClientContext = {
  timezone: string | null;
  languages: string[];
  user_agent: string | null;
  platform: string | null;
};

export function captureClientContext(): ClientContext {
  if (typeof navigator === "undefined") {
    return { timezone: null, languages: [], user_agent: null, platform: null };
  }
  let timezone: string | null = null;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    /* ignore */
  }
  const languages = Array.isArray(navigator.languages) && navigator.languages.length
    ? [...navigator.languages]
    : navigator.language
      ? [navigator.language]
      : [];
  const uaData = (navigator as unknown as { userAgentData?: { platform?: string } }).userAgentData;
  return {
    timezone,
    languages,
    user_agent: navigator.userAgent ?? null,
    platform: uaData?.platform ?? null,
  };
}
