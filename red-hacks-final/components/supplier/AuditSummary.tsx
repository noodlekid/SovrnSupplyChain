"use client";
/* =========================================================================
   PROVENANCE // right-rail: auditor console (Overview · Anomalies)
   ========================================================================= */
import { useMemo, useState } from "react";

import { COUNTRIES } from "@/lib/supplier/data";
import { ENGINE } from "@/lib/supplier/engine";
import type {
  AttestationLike,
  AttMap,
  Check,
  Finding,
} from "@/lib/supplier/types";

import type { IconName } from "./primitives";
import { ContentMeter, Icon } from "./primitives";

/* ---- anomaly category metadata ------------------------------------------ */
const CATEGORY_META: Record<Check["key"], { icon: IconName; label: string }> = {
  tamper: { icon: "hash", label: "Tampered hash" },
  location: { icon: "pin", label: "Location spoofing" },
  qty: { icon: "layers", label: "Quantity inconsistency" },
  struct: { icon: "node", label: "Broken reference" },
  sig: { icon: "key", label: "Signature / registry" },
  temporal: { icon: "clock", label: "Temporal anomaly" },
  labour: { icon: "cube", label: "Labour reporting" },
};

/* ---- one expandable anomaly finding ------------------------------------- */
function FindingCard({ f, onInspect }: { f: Finding; onInspect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const m = CATEGORY_META[f.category] ?? { icon: "warn" as IconName, label: f.label };
  const col = f.severity === "critical" ? "var(--bad)" : "var(--warn)";
  return (
    <div className="finding" data-sev={f.severity}>
      <button className="finding-head" onClick={() => setOpen((o) => !o)}>
        <span
          style={{
            width: 26,
            height: 26,
            borderRadius: 6,
            display: "grid",
            placeItems: "center",
            flex: "none",
            marginTop: 1,
            color: col,
            background: `color-mix(in oklab, ${col} 15%, transparent)`,
          }}
        >
          <Icon name={m.icon} size={14} />
        </span>
        <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--txt-1)", lineHeight: 1.3 }}>
            {m.label}{" "}
            <span
              className="sev-tag"
              style={{ color: col, borderColor: `color-mix(in oklab, ${col} 45%, transparent)` }}
            >
              {f.severity}
            </span>
          </div>
          <div
            className="mono"
            style={{
              fontSize: 9.5,
              color: "var(--txt-dim)",
              marginTop: 3,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {f.product} · {f.attId}
          </div>
        </div>
        <Icon
          name="chevD"
          size={13}
          style={{
            color: "var(--txt-dim)",
            transform: open ? "none" : "rotate(-90deg)",
            transition: "transform .15s",
            flex: "none",
            marginTop: 4,
          }}
        />
      </button>
      {open && (
        <div className="finding-body">
          <div className="why-label">Why this is flagged</div>
          <p className="why">{f.detail}</p>
          <button className="btn-ghost sm" onClick={() => onInspect(f.attId)}>
            Inspect node in graph
            <Icon name="arrow" size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

interface AuditSummaryProps {
  atts: AttestationLike[];
  attMap: AttMap;
  finished: AttestationLike | undefined;
  onVerifyAll: () => void;
  onInspect: (id: string) => void;
  tamperedId: string | null;
  tab: "anomalies" | "overview";
  setTab: (t: "anomalies" | "overview") => void;
}

export function AuditSummary({
  atts,
  attMap,
  finished,
  onVerifyAll,
  onInspect,
  tamperedId,
  tab,
  setTab,
}: AuditSummaryProps) {
  const roll = finished ? ENGINE.rollup(finished, attMap) : null;
  const tamperedSet = useMemo(
    () => new Set(tamperedId ? [tamperedId] : []),
    [tamperedId],
  );
  const findings = useMemo(
    () => ENGINE.scanAnomalies(atts, attMap, tamperedSet),
    [atts, attMap, tamperedSet],
  );
  const flagged = useMemo(() => new Set(findings.map((f) => f.attId)), [findings]);
  const crit = findings.filter((f) => f.severity === "critical").length;
  const warn = findings.length - crit;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "14px 16px 0", borderBottom: "1px solid var(--line)" }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--txt-dim)" }}>
          AUDIT CONSOLE
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--txt-1)", marginTop: 3 }}>
          Chain of custody
        </div>
        <div className="audit-tabs">
          <button data-on={tab === "anomalies"} onClick={() => setTab("anomalies")}>
            Anomalies{" "}
            {findings.length > 0 && (
              <span className="tab-count" data-crit={crit > 0}>
                {findings.length}
              </span>
            )}
          </button>
          <button data-on={tab === "overview"} onClick={() => setTab("overview")}>
            Overview
          </button>
        </div>
      </div>

      <div className="scroll" style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
        {tab === "overview" ? (
          <>
            <div className="stat-grid">
              <div>
                <b>{atts.length}</b>
                <span>attestations</span>
              </div>
              <div>
                <b style={{ color: flagged.size ? "var(--warn)" : "var(--ok)" }}>
                  {atts.length - flagged.size}
                </b>
                <span>clean</span>
              </div>
              <div className="stat-click" onClick={() => setTab("anomalies")}>
                <b style={{ color: crit ? "var(--bad)" : warn ? "var(--warn)" : "var(--ok)" }}>
                  {flagged.size}
                </b>
                <span>flagged →</span>
              </div>
              <div>
                <b style={{ color: crit ? "var(--bad)" : "var(--txt-1)" }}>{crit}</b>
                <span>critical</span>
              </div>
            </div>
            {roll && finished && (
              <div style={{ marginTop: 16 }}>
                <div className="sub-label">Finished product · {finished.product}</div>
                <ContentMeter pct={roll.caPct} designation={roll.designation} tier={roll.tier} />
                <div
                  className="mono"
                  style={{ fontSize: 10, color: "var(--txt-dim)", marginTop: 8, lineHeight: 1.5 }}
                >
                  {roll.nodes.length} attestations in this product’s provenance · last
                  transformation in{" "}
                  {COUNTRIES[roll.lastTransform || finished.country]?.name}
                  {crit > 0 && (
                    <span style={{ color: "var(--warn)" }}>
                      {" "}
                      · {crit} critical finding(s) upstream may overstate this figure
                    </span>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {findings.length === 0 ? (
              <div className="empty">
                <Icon name="shield" size={20} style={{ color: "var(--ok)", margin: "0 auto 8px" }} />
                No anomalies detected.
                <br />
                Every attestation passes the integrity suite.
              </div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                  <div className="sev-pill" data-sev="critical">
                    <b>{crit}</b> critical
                  </div>
                  <div className="sev-pill" data-sev="warning">
                    <b>{warn}</b> warnings
                  </div>
                </div>
                {findings.map((f, i) => (
                  <FindingCard key={f.attId + f.category + i} f={f} onInspect={onInspect} />
                ))}
              </>
            )}
          </>
        )}
      </div>
      <div style={{ padding: "12px 16px", borderTop: "1px solid var(--line)" }}>
        <button className="btn-primary" style={{ width: "100%" }} onClick={onVerifyAll}>
          <Icon name="refresh" size={14} />
          Re-run full verification
        </button>
      </div>
    </div>
  );
}

export default AuditSummary;
