/* =========================================================================
   PROVENANCE // shared primitives
   ========================================================================= */
import type { CSSProperties, ReactNode } from "react";

import { COUNTRIES } from "@/lib/supplier/data";
import type { CheckStatus, Tier } from "@/lib/supplier/types";

export type IconName =
  | "check"
  | "cross"
  | "warn"
  | "plus"
  | "chevR"
  | "chevD"
  | "key"
  | "hash"
  | "pen"
  | "node"
  | "cube"
  | "arrow"
  | "shield"
  | "pin"
  | "layers"
  | "search"
  | "clock"
  | "dot"
  | "refresh"
  | "flow"
  | "ledger"
  | "tree";

interface IconProps {
  name: IconName;
  size?: number;
  style?: CSSProperties;
}

/* ---- Simple, geometric line icons (kept minimal on purpose) ------------- */
export function Icon({ name, size = 14, style }: IconProps) {
  const s: CSSProperties = {
    width: size,
    height: size,
    display: "block",
    flex: "none",
    ...style,
  };
  const p = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const paths: Record<IconName, ReactNode> = {
    check: <polyline points="3.5,8.5 6.5,11.5 12.5,4.5" {...p} />,
    cross: (
      <g {...p}>
        <line x1="4" y1="4" x2="12" y2="12" />
        <line x1="12" y1="4" x2="4" y2="12" />
      </g>
    ),
    warn: (
      <g {...p}>
        <path d="M8 2.5 14.5 13.5 1.5 13.5Z" />
        <line x1="8" y1="6.5" x2="8" y2="9.5" />
        <circle cx="8" cy="11.6" r="0.2" />
      </g>
    ),
    plus: (
      <g {...p}>
        <line x1="8" y1="3.5" x2="8" y2="12.5" />
        <line x1="3.5" y1="8" x2="12.5" y2="8" />
      </g>
    ),
    chevR: <polyline points="6,3.5 10.5,8 6,12.5" {...p} />,
    chevD: <polyline points="3.5,6 8,10.5 12.5,6" {...p} />,
    key: (
      <g {...p}>
        <circle cx="5.5" cy="5.5" r="2.6" />
        <path d="M7.4 7.4 13 13M11 11l1.6-1.6M12.4 12.4 14 10.8" />
      </g>
    ),
    hash: (
      <g {...p}>
        <line x1="5.5" y1="3" x2="4" y2="13" />
        <line x1="11" y1="3" x2="9.5" y2="13" />
        <line x1="3" y1="6" x2="13" y2="6" />
        <line x1="2.5" y1="10" x2="12.5" y2="10" />
      </g>
    ),
    pen: (
      <g {...p}>
        <path d="M3 13l1.5-3.5L11 3l2.5 2.5L7 12 3.5 13.5Z" />
        <line x1="9.5" y1="4.5" x2="12" y2="7" />
      </g>
    ),
    node: (
      <g {...p}>
        <rect x="2.5" y="6" width="4" height="4" rx="0.7" />
        <rect x="9.5" y="2.5" width="4" height="3.2" rx="0.7" />
        <rect x="9.5" y="9.5" width="4" height="3.2" rx="0.7" />
        <path d="M6.5 8h1.4M7.9 8V4.1h1.6M7.9 8v3.1h1.6" />
      </g>
    ),
    cube: (
      <g {...p}>
        <path d="M8 2 14 5v6l-6 3-6-3V5Z" />
        <path d="M2 5l6 3 6-3M8 8v6" />
      </g>
    ),
    arrow: (
      <g {...p}>
        <line x1="3" y1="8" x2="12.5" y2="8" />
        <polyline points="9,4.5 13,8 9,11.5" />
      </g>
    ),
    shield: (
      <g {...p}>
        <path d="M8 2 13 4v4.5C13 11.5 8 14 8 14S3 11.5 3 8.5V4Z" />
        <polyline points="5.8,8 7.3,9.5 10.2,6" />
      </g>
    ),
    pin: (
      <g {...p}>
        <path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 9.8 8 14 8 14Z" />
        <circle cx="8" cy="6.4" r="1.5" />
      </g>
    ),
    layers: (
      <g {...p}>
        <path d="M8 2 14 5l-6 3-6-3Z" />
        <path d="M2 8l6 3 6-3M2 11l6 3 6-3" />
      </g>
    ),
    search: (
      <g {...p}>
        <circle cx="7" cy="7" r="4" />
        <line x1="10" y1="10" x2="13.5" y2="13.5" />
      </g>
    ),
    clock: (
      <g {...p}>
        <circle cx="8" cy="8" r="5.5" />
        <polyline points="8,4.8 8,8 10.4,9.4" />
      </g>
    ),
    dot: <circle cx="8" cy="8" r="3" fill="currentColor" stroke="none" />,
    refresh: (
      <g {...p}>
        <path d="M12.5 6.5A5 5 0 1 0 13 9" />
        <polyline points="12.8,3 12.8,6.5 9.3,6.5" />
      </g>
    ),
    flow: (
      <g {...p}>
        <circle cx="3.5" cy="8" r="1.8" />
        <circle cx="12.5" cy="4.5" r="1.8" />
        <circle cx="12.5" cy="11.5" r="1.8" />
        <path d="M5.3 8h2M10.7 5.2 7.4 7.3M10.7 10.8 7.4 8.7" />
      </g>
    ),
    ledger: (
      <g {...p}>
        <rect x="2.5" y="2.5" width="11" height="11" rx="1" />
        <line x1="2.5" y1="6" x2="13.5" y2="6" />
        <line x1="2.5" y1="10" x2="13.5" y2="10" />
      </g>
    ),
    tree: (
      <g {...p}>
        <rect x="6" y="2.5" width="4" height="2.6" rx="0.5" />
        <rect x="2" y="10.5" width="4" height="2.6" rx="0.5" />
        <rect x="10" y="10.5" width="4" height="2.6" rx="0.5" />
        <path d="M8 5.1v2.4M8 7.5H4v3M8 7.5h4v3" />
      </g>
    ),
  };
  return (
    <svg viewBox="0 0 16 16" style={s} aria-hidden="true">
      {paths[name] ?? null}
    </svg>
  );
}

/* ---- Tier / type metadata (stored 0-3, DISPLAYED 1-4) -------------------- */
export const TIER_META: Record<Tier, { hue: string; label: string }> = {
  0: { hue: "var(--c-raw)", label: "RAW" },
  1: { hue: "var(--c-comp)", label: "COMP" },
  2: { hue: "var(--c-sub)", label: "SUB" },
  3: { hue: "var(--c-fin)", label: "FINAL" },
};
export const tierNo = (t: Tier): number => t + 1; // display number

export function statusColor(s: string): string {
  return s === "pass" || s === "verified"
    ? "var(--ok)"
    : s === "warn"
      ? "var(--warn)"
      : s === "fail" || s === "revoked"
        ? "var(--bad)"
        : "var(--txt-dim)";
}

/* ---- Status dot + label -------------------------------------------------- */
export function StatusDot({
  status,
  label,
  size = 7,
}: {
  status: CheckStatus | "verified" | "revoked";
  label?: string;
  size?: number;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          background: statusColor(status),
          boxShadow: `0 0 0 3px color-mix(in oklab, ${statusColor(status)} 18%, transparent)`,
          flex: "none",
        }}
      />
      {label && <span style={{ color: statusColor(status) }}>{label}</span>}
    </span>
  );
}

/* ---- Country flag + code ------------------------------------------------- */
export function Country({ code, withName }: { code: string; withName?: boolean }) {
  const c = COUNTRIES[code] ?? { flag: "🏳", name: code, code, domestic: false };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        color: c.domestic ? "var(--accent)" : "var(--txt-2)",
      }}
    >
      <span style={{ fontSize: "0.95em" }}>{c.flag}</span>
      <span className="mono" style={{ fontWeight: 600 }}>
        {code}
      </span>
      {withName && <span style={{ color: "var(--txt-dim)" }}>{c.name}</span>}
    </span>
  );
}

/* ---- Type chip ----------------------------------------------------------- */
export function TypeChip({ tier }: { tier: Tier }) {
  const m = TIER_META[tier];
  return (
    <span
      className="mono"
      style={{
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: "0.08em",
        color: m.hue,
        border: `1px solid color-mix(in oklab, ${m.hue} 45%, transparent)`,
        background: `color-mix(in oklab, ${m.hue} 12%, transparent)`,
        padding: "2px 6px",
        borderRadius: 3,
        lineHeight: 1,
      }}
    >
      {m.label}
    </span>
  );
}

/* ---- Canadian-content meter --------------------------------------------- */
export function ContentMeter({
  pct,
  designation,
  tier,
  compact,
}: {
  pct: number;
  designation: string;
  tier: "product" | "made" | "none";
  compact?: boolean;
}) {
  const color =
    tier === "product"
      ? "var(--ok)"
      : tier === "made"
        ? "var(--accent)"
        : "var(--txt-dim)";
  return (
    <div style={{ width: "100%" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 6,
        }}
      >
        <span
          style={{
            fontSize: 10,
            letterSpacing: "0.1em",
            color: "var(--txt-dim)",
            textTransform: "uppercase",
          }}
        >
          Canadian content
        </span>
        <span
          className="mono"
          style={{ fontSize: compact ? 15 : 20, fontWeight: 600, color }}
        >
          {pct.toFixed(1)}
          <span style={{ fontSize: "0.6em", color: "var(--txt-dim)" }}>%</span>
        </span>
      </div>
      <div
        style={{
          position: "relative",
          height: 8,
          background: "var(--panel-3)",
          borderRadius: 2,
          overflow: "hidden",
          border: "1px solid var(--line)",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: `${Math.min(100, pct)}%`,
            background: color,
            transition: "width .45s cubic-bezier(.4,0,.2,1)",
          }}
        />
        <div
          title="Made in Canada · 51%"
          style={{
            position: "absolute",
            left: "51%",
            top: -2,
            bottom: -2,
            width: 1,
            background: "var(--txt-2)",
            opacity: 0.5,
          }}
        />
        <div
          title="Product of Canada · 98%"
          style={{
            position: "absolute",
            left: "98%",
            top: -2,
            bottom: -2,
            width: 1,
            background: "var(--txt-2)",
            opacity: 0.5,
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: 6,
        }}
      >
        <span className="mono" style={{ fontSize: 11, fontWeight: 700, color }}>
          {designation}
        </span>
        <span className="mono" style={{ fontSize: 10, color: "var(--txt-dim)" }}>
          51 · 98 thresholds
        </span>
      </div>
    </div>
  );
}

/* ---- Small labelled field ----------------------------------------------- */
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label style={{ display: "block", marginBottom: 12 }}>
      <div
        style={{
          fontSize: 10,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--txt-dim)",
          marginBottom: 5,
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>{label}</span>
        {hint && (
          <span style={{ textTransform: "none", letterSpacing: 0 }}>{hint}</span>
        )}
      </div>
      {children}
    </label>
  );
}

/* ---- Formatting helpers -------------------------------------------------- */
export function money(n: number): string {
  return "$" + (n || 0).toLocaleString("en-CA", { maximumFractionDigits: 0 });
}
export function shortHash(h: string | undefined, n = 10): string {
  const x = (h ?? "").replace(/^sha256:/, "");
  return x.slice(0, n) + "…" + x.slice(-4);
}
