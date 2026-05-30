"use client";
/* =========================================================================
   PROVENANCE // app shell
   Two roles — AUDITOR (traverse & verify the chain) and SUPPLIER (issue new
   attestations). Graph is the main stage; one contextual right rail.
   ========================================================================= */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import { ATTESTATIONS, SUPPLIERS, supplierById } from "@/lib/supplier/data";
import { captureClientContext } from "@/lib/client-context";
import { ENGINE } from "@/lib/supplier/engine";
import type {
  Attestation,
  AttMap,
  Draft,
  LayoutId,
  LogLine,
  ModeId,
  NumericDraft,
  Rollup,
  Tier,
  ViewId,
} from "@/lib/supplier/types";

import { AuditSummary } from "./AuditSummary";
import { Console } from "./Console";
import type { GraphAtt } from "./GraphCanvas";
import { GraphCanvas } from "./GraphCanvas";
import { Inspector } from "./Inspector";
import { NodeDetail } from "./NodeDetail";
import { Icon, TIER_META, tierNo } from "./primitives";
import type { Tweaks } from "./TweaksPanel";
import { TweaksPanel, useTweaks } from "./TweaksPanel";
import { ViewToggle } from "./ViewToggle";

const now = () =>
  new Date().toLocaleTimeString("en-GB", { hour12: false });

const ACCENT_OPTS = [
  "oklch(0.605 0.205 22)",
  "oklch(0.66 0.13 55)",
  "oklch(0.6 0.14 245)",
  "oklch(0.66 0.13 160)",
];
const TWEAK_DEFAULTS: Tweaks = {
  accent: "oklch(0.605 0.205 22)",
  density: "regular",
  layout: "ledger",
  console: true,
};

export function SupplierConsole() {
  const searchParams = useSearchParams();
  const entryApplied = useRef(false);

  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [atts, setAtts] = useState<Attestation[]>(() => ATTESTATIONS.slice());
  const [view, setView] = useState<ViewId>("auditor");
  const [supplierId, setSupplierId] = useState("SUP-0481");
  const [mode, setMode] = useState<ModeId>("browse");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [layout, setLayout] = useState<LayoutId>(t.layout);
  const [idOpen, setIdOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tamperedId, setTamperedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<Tier>>(new Set());
  const [auditTab, setAuditTab] = useState<"anomalies" | "overview">("anomalies");
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [connScenario, setConnScenario] = useState<"clean" | "vpn" | "tor" | "sockpuppet">("clean");
  const [log, setLog] = useState<LogLine[]>([
    { t: now(), lvl: "sys", msg: "supplier registry synced · 19 verified identities" },
    { t: now(), lvl: "info", msg: "chain of custody loaded · 19 attestations · 0 anomalies" },
  ]);

  useEffect(() => setLayout(t.layout), [t.layout]);

  // Landing "Supplier" button → /supplier?view=supplier: open Supplier view + console.
  useEffect(() => {
    if (entryApplied.current) return;
    if (searchParams.get("view") !== "supplier") return;
    entryApplied.current = true;
    setView("supplier");
    setConsoleOpen(true);
    setLog((L) => [...L, { t: now(), lvl: "sys", msg: "view → SUPPLIER" }]);
  }, [searchParams]);

  const supplier = supplierById(supplierId)!;
  const attMap = useMemo<AttMap>(
    () => Object.fromEntries(atts.map((a) => [a.id, a])),
    [atts],
  );
  const ledger = useMemo(() => ENGINE.quantityLedger(atts, attMap), [atts, attMap]);
  const finished = (attMap["att:5c128a4d"] || atts.find((a) => a.tier === 3)) as
    | Attestation
    | undefined;

  function pushLog(lvl: LogLine["lvl"], msg: string) {
    setLog((L) => [...L, { t: now(), lvl, msg }]);
  }
  function toggleTier(tier: Tier) {
    setCollapsed((c) => {
      const n = new Set(c);
      if (n.has(tier)) n.delete(tier);
      else n.add(tier);
      return n;
    });
  }
  function inspectNode(id: string) {
    const a = attMap[id];
    if (a)
      setCollapsed((c) => {
        const n = new Set(c);
        n.delete(a.tier);
        return n;
      });
    setFocusedId(id);
  }

  function startIssue() {
    setDraft({
      id: "__draft__",
      supplier: supplierId,
      product: "",
      type: "subassembly",
      tier: 2,
      country: supplier.country,
      qty: "",
      unit: "modules",
      materialsCost: "",
      labourCost: "",
      labourHours: "",
      subTransform: true,
      inputs: [],
      issued: new Date().toISOString(),
      signature: null,
      signed: false,
    });
    setMode("issue");
    setFocusedId(null);
    setCollapsed(new Set());
    setQuery("");
    pushLog("sys", `draft attestation opened · signer ${supplierId}`);
  }
  function cancelIssue() {
    setMode("browse");
    setDraft(null);
    pushLog("warn", "draft discarded");
  }

  function toggleInput(att: GraphAtt) {
    const has = draft ? draft.inputs.some((i) => i.ref === att.id) : false;
    setDraft((d) => {
      if (!d) return d;
      const inputs = has
        ? d.inputs.filter((i) => i.ref !== att.id)
        : [...d.inputs, { ref: att.id, qty: 0, unit: att.unit }];
      return { ...d, inputs };
    });
    pushLog("info", `input ${att.id} ${has ? "removed" : "referenced"}`);
  }

  function submit(finalDraft: NumericDraft, hash: string, roll: Rollup) {
    const id = "att:" + hash.replace("sha256:", "").slice(0, 8);
    const rec: Attestation = {
      ...finalDraft,
      id,
      contentHash: hash,
      signed: true,
      signerFpr: supplier.fpr,
    };
    setAtts((A) => [...A, rec]);
    setMode("browse");
    setDraft(null);
    setFocusedId(id);
    pushLog("ok", `attestation ${id} signed by ${supplierId} · committed to chain`);
    pushLog(
      "ok",
      `→ ${rec.product} · ${roll.designation} · ${roll.caPct.toFixed(1)}% CA content`,
    );
    void assessConnectionRisk(rec.product, finalDraft.country);
  }

  // Auditor-side threat model: score the connection/browser this submission arrived from.
  async function assessConnectionRisk(product: string, country: string) {
    pushLog("sys", `assessing submission connection risk · scenario ${connScenario}…`);
    setConsoleOpen(true);
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          supplier_id: supplierId,
          claimed_country: country,
          scenario: connScenario,
          client_context: captureClientContext(),
        }),
      });
      const risk = await res.json();
      const band = String(risk.risk_band ?? "unknown").toUpperCase();
      const lvl = risk.risk_band === "high" ? "bad" : risk.risk_band === "medium" ? "warn" : "ok";
      pushLog(
        lvl,
        `connection risk ${band} · score ${risk.risk_score}/100 · ${(risk.reasons ?? []).length} signal(s) for ${product}`,
      );
      (risk.reasons ?? [])
        .slice(0, 4)
        .forEach((r: { severity: string; signal: string; detail: string }) =>
          pushLog(r.severity === "high" ? "bad" : "warn", `  ${r.signal} · ${r.detail}`),
        );
    } catch {
      pushLog("warn", "submission-risk service unavailable");
    }
  }

  function switchSupplier(id: string) {
    setSupplierId(id);
    setIdOpen(false);
    if (mode === "issue") setDraft((d) => (d ? { ...d, supplier: id } : d));
    const s = supplierById(id);
    if (s) pushLog("sys", `identity switched · ${id} ${s.short} · key ${s.fpr.slice(0, 11)}…`);
  }

  function verifyAll() {
    pushLog("sys", "running full-chain verification…");
    const tset = new Set(tamperedId ? [tamperedId] : []);
    const findings = ENGINE.scanAnomalies(atts, attMap, tset);
    const flagged = new Set(findings.map((f) => f.attId));
    const crit = findings.filter((f) => f.severity === "critical").length;
    findings
      .slice(0, 8)
      .forEach((f) =>
        pushLog(f.severity === "critical" ? "bad" : "warn", `${f.attId} · ${f.label.toLowerCase()}`),
      );
    pushLog(
      crit ? "bad" : flagged.size ? "warn" : "ok",
      `verification complete · ${atts.length - flagged.size} clean · ${flagged.size} flagged · ${crit} critical`,
    );
    setConsoleOpen(true);
    setAuditTab("anomalies");
  }

  function setView2(v: ViewId) {
    setView(v);
    if (v === "auditor" && mode === "issue") cancelIssue();
    setFocusedId(null);
    pushLog("sys", `view → ${v.toUpperCase()}`);
    setConsoleOpen(true);
  }

  const selectedRefs = draft ? draft.inputs.map((i) => i.ref) : [];
  const focused = focusedId ? attMap[focusedId] : null;
  const accent = t.accent || ACCENT_OPTS[0];
  const rootStyle = {
    "--accent": accent,
    "--accent-soft": `color-mix(in oklab, ${accent} 16%, transparent)`,
    fontSize: t.density === "compact" ? 12.5 : t.density === "comfy" ? 14 : 13.2,
  } as CSSProperties;

  return (
    <div className="prov-root app-root" style={rootStyle}>
      {/* ============ TOP BAR ============ */}
      <header className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
          <Link href="/" className="logo-mark" title="Back to home">
            <span />
          </Link>
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "-0.01em",
                color: "var(--txt-1)",
              }}
            >
              PROVENANCE
              <span style={{ color: "var(--txt-dim)", fontWeight: 400 }}>
                {" "}
                / {view === "auditor" ? "Audit Console" : "Supplier Console"}
              </span>
            </div>
            <div
              className="mono"
              style={{ fontSize: 9.5, color: "var(--txt-dim)", letterSpacing: "0.04em" }}
            >
              Cryptographic Provenance for Canadian Supply Chains
            </div>
          </div>
        </div>

        <ViewToggle view={view} setView={setView2} />

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {view === "supplier" ? (
            <>
              <select
                value={connScenario}
                onChange={(e) =>
                  setConnScenario(e.target.value as "clean" | "vpn" | "tor" | "sockpuppet")
                }
                title="Demo: simulate the connection this submission arrives from (drives the threat model)"
                className="mono"
                style={{
                  fontSize: 10.5,
                  padding: "7px 9px",
                  borderRadius: 8,
                  background: "var(--bg-2, #14161c)",
                  color: "var(--txt-2)",
                  border: "1px solid var(--line, #2a2f3a)",
                }}
              >
                <option value="clean">conn · this browser (CA)</option>
                <option value="vpn">conn · VPN (RU)</option>
                <option value="tor">conn · Tor exit</option>
                <option value="sockpuppet">conn · shared IP</option>
              </select>
              <button
                className="btn-issue topbar-issue"
                onClick={startIssue}
                disabled={mode === "issue"}
              >
                <Icon name="plus" size={14} />
                Issue attestation
              </button>
              <div style={{ position: "relative" }}>
                <button className="id-switch" onClick={() => setIdOpen((o) => !o)}>
                  <div className="ava" style={{ background: TIER_META[supplier.tier].hue }}>
                    {supplier.short.slice(0, 2)}
                  </div>
                  <div style={{ textAlign: "left" }}>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: "var(--txt-1)",
                        lineHeight: 1.1,
                      }}
                    >
                      {supplier.name}
                    </div>
                    <div className="mono" style={{ fontSize: 9, color: "var(--txt-dim)" }}>
                      {supplier.id} · {supplier.role}
                    </div>
                  </div>
                  <Icon name="chevD" size={12} style={{ color: "var(--txt-dim)" }} />
                </button>
                {idOpen && (
                  <>
                    <div
                      style={{ position: "fixed", inset: 0, zIndex: 40 }}
                      onClick={() => setIdOpen(false)}
                    />
                    <div className="id-menu scroll">
                      <div className="id-menu-head">Sign as identity</div>
                      {SUPPLIERS.map((s) => (
                        <button
                          key={s.id}
                          className="id-menu-row"
                          data-on={s.id === supplierId}
                          onClick={() => switchSupplier(s.id)}
                        >
                          <div className="ava sm" style={{ background: TIER_META[s.tier].hue }}>
                            {s.short.slice(0, 2)}
                          </div>
                          <div style={{ flex: 1, textAlign: "left", minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 11.5,
                                fontWeight: 600,
                                color: "var(--txt-1)",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {s.name}
                            </div>
                            <div className="mono" style={{ fontSize: 9, color: "var(--txt-dim)" }}>
                              {s.id} · T{tierNo(s.tier)} · {s.city}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="auditor-badge">
              <Icon name="shield" size={14} style={{ color: "var(--accent)" }} />
              <div style={{ textAlign: "left" }}>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "var(--txt-1)",
                    lineHeight: 1.1,
                  }}
                >
                  Trade Compliance Auditor
                </div>
                <div className="mono" style={{ fontSize: 9, color: "var(--txt-dim)" }}>
                  read-only · full-chain access
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ============ BODY ============ */}
      <div className="body">
        <main className="canvas-wrap">
          <GraphCanvas
            atts={atts}
            draft={draft}
            mode={mode}
            selectedRefs={selectedRefs}
            onToggleInput={toggleInput}
            onFocus={(id) => mode !== "issue" && setFocusedId(id)}
            focusedId={focusedId}
            layout={layout}
            setLayout={setLayout}
            ledger={ledger}
            attMap={attMap}
            collapsed={collapsed}
            toggleTier={toggleTier}
            mineId={view === "supplier" ? supplierId : null}
            query={query}
            setQuery={setQuery}
          />
        </main>

        <aside className="rail-right">
          {view === "supplier" && mode === "issue" && draft ? (
            <Inspector
              draft={draft}
              setDraft={setDraft}
              supplier={supplier}
              attMap={attMap}
              allAtts={atts}
              ledger={ledger}
              onSubmit={submit}
              onCancel={cancelIssue}
            />
          ) : focused ? (
            <NodeDetail
              att={focused}
              attMap={attMap}
              allAtts={atts}
              tampered={tamperedId === focused.id}
              canTamper={view === "auditor"}
              onFocusRef={(ref) => attMap[ref] && setFocusedId(ref)}
              onTamper={() => {
                const nv = tamperedId === focused.id ? null : focused.id;
                setTamperedId(nv);
                pushLog(
                  nv ? "bad" : "info",
                  nv
                    ? `tamper simulated on ${focused.id} · hash mismatch`
                    : `tamper cleared on ${focused.id}`,
                );
              }}
            />
          ) : view === "auditor" ? (
            <AuditSummary
              atts={atts}
              attMap={attMap}
              finished={finished}
              onVerifyAll={verifyAll}
              onInspect={inspectNode}
              tamperedId={tamperedId}
              tab={auditTab}
              setTab={setAuditTab}
            />
          ) : (
            <div className="empty-rail">
              <Icon
                name="pen"
                size={22}
                style={{ color: "var(--txt-dim)", margin: "0 auto 10px" }}
              />
              <div style={{ fontWeight: 600, color: "var(--txt-2)" }}>Issue an attestation</div>
              <div style={{ fontSize: 11, color: "var(--txt-dim)", marginTop: 4 }}>
                Press <strong style={{ color: "var(--txt-2)" }}>Issue attestation</strong> to
                record a new signed step, or click any node to inspect it.
              </div>
            </div>
          )}
        </aside>
      </div>

      {t.console && <Console lines={log} open={consoleOpen} setOpen={setConsoleOpen} />}

      <TweaksPanel tweaks={t} setTweak={setTweak} accentOptions={ACCENT_OPTS} consoleOpen={consoleOpen && t.console} />
    </div>
  );
}

export default SupplierConsole;
