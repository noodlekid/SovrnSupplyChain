"use client";
/* =========================================================================
   PROVENANCE // issue-attestation inspector  (right rail)
   Stepped lifecycle: Inputs -> Declaration -> Costs -> Review -> Sign -> Submit,
   with live Canadian-content rollup and the integrity-check suite.
   ========================================================================= */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import { COUNTRIES, supplierById } from "@/lib/supplier/data";
import { ENGINE } from "@/lib/supplier/engine";
import type {
  AttestationLike,
  AttestationType,
  AttMap,
  Draft,
  Ledger,
  NumericDraft,
  Rollup,
  Supplier,
  Tier,
} from "@/lib/supplier/types";

import { CheckRow } from "./CheckRow";
import type { IconName } from "./primitives";
import {
  ContentMeter,
  Country,
  Field,
  Icon,
  money,
  statusColor,
  StatusDot,
  TIER_META,
  TypeChip,
} from "./primitives";

const STEPS: { id: string; label: string; icon: IconName }[] = [
  { id: "inputs", label: "Inputs", icon: "node" },
  { id: "declare", label: "Declare", icon: "cube" },
  { id: "costs", label: "Costs", icon: "layers" },
  { id: "review", label: "Review", icon: "hash" },
  { id: "sign", label: "Sign", icon: "pen" },
  { id: "submit", label: "Submit", icon: "shield" },
];

const UNITS = ["units", "kg", "cells", "m²", "packs", "boards", "modules", "bays", "litres"];
const TYPES: { v: AttestationType; t: Tier; label: string }[] = [
  { v: "raw_material", t: 0, label: "Raw material supply" },
  { v: "component", t: 1, label: "Manufacturing" },
  { v: "subassembly", t: 2, label: "Sub-assembly" },
  { v: "finished", t: 3, label: "Final assembly" },
];

function num(v: number | string): number {
  const n = parseFloat(String(v));
  return isNaN(n) ? 0 : n;
}

export function numericDraft(d: Draft): NumericDraft {
  return {
    ...d,
    qty: num(d.qty),
    materialsCost: num(d.materialsCost),
    labourCost: num(d.labourCost),
    labourHours: num(d.labourHours),
    inputs: d.inputs.map((i) => ({ ref: i.ref, qty: num(i.qty), unit: i.unit })),
  };
}

/* ---- step header / progress --------------------------------------------- */
function Stepper({
  step,
  setStep,
  maxReached,
}: {
  step: number;
  setStep: (n: number) => void;
  maxReached: number;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", padding: "0 2px", gap: 0 }}>
      {STEPS.map((s, i) => {
        const active = i === step;
        const done = i < step;
        const reachable = i <= maxReached;
        return (
          <Fragment key={s.id}>
            <button
              onClick={() => reachable && setStep(i)}
              disabled={!reachable}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                border: "none",
                background: "none",
                cursor: reachable ? "pointer" : "default",
                font: "inherit",
                flex: 1,
                padding: 0,
                opacity: reachable ? 1 : 0.4,
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 11,
                  fontWeight: 700,
                  background: active
                    ? "var(--accent)"
                    : done
                      ? "var(--accent-soft)"
                      : "var(--panel-3)",
                  color: active ? "#fff" : done ? "var(--accent)" : "var(--txt-dim)",
                  border: `1px solid ${active ? "var(--accent)" : done ? "var(--accent)" : "var(--line-2)"}`,
                }}
              >
                {done ? <Icon name="check" size={12} /> : i + 1}
              </span>
              <span
                className="mono"
                style={{
                  fontSize: 8.5,
                  letterSpacing: "0.04em",
                  color: active ? "var(--txt-1)" : "var(--txt-dim)",
                  textTransform: "uppercase",
                }}
              >
                {s.label}
              </span>
            </button>
            {i < STEPS.length - 1 && (
              <span
                style={{
                  height: 1,
                  flex: 0.4,
                  background: done ? "var(--accent)" : "var(--line-2)",
                  marginBottom: 18,
                }}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/* ---- input row in step 1 ------------------------------------------------- */
function InputRow({
  inp,
  src,
  ledger,
  onQty,
  onRemove,
}: {
  inp: { ref: string; qty: number | string; unit: string };
  src: AttestationLike;
  ledger: Ledger;
  onQty: (ref: string, v: string) => void;
  onRemove: (ref: string) => void;
}) {
  const led = ledger[inp.ref];
  const avail = led ? led.avail : 0;
  const over = num(inp.qty) > avail;
  return (
    <div
      style={{
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "var(--line-2)",
        borderLeftWidth: "3px",
        borderLeftColor: TIER_META[src.tier].hue,
        borderRadius: 5,
        padding: "8px 10px",
        marginBottom: 8,
        background: "var(--panel-2)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 6,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--txt-1)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {src.product}
          </div>
          <div className="mono" style={{ fontSize: 9.5, color: "var(--txt-dim)" }}>
            {src.id} · {supplierById(src.supplier)?.short}
          </div>
        </div>
        <button className="x-btn" onClick={() => onRemove(inp.ref)}>
          <Icon name="cross" size={11} />
        </button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          className="inp mono"
          type="number"
          value={inp.qty}
          min="0"
          onChange={(e) => onQty(inp.ref, e.target.value)}
          style={{
            width: 92,
            borderColor: over ? "var(--bad)" : undefined,
            color: over ? "var(--bad)" : undefined,
          }}
        />
        <span className="mono" style={{ fontSize: 11, color: "var(--txt-2)" }}>
          {inp.unit}
        </span>
        <span style={{ flex: 1 }} />
        <span
          className="mono"
          style={{ fontSize: 10, color: over ? "var(--bad)" : "var(--txt-dim)" }}
        >
          {over
            ? `over by ${(num(inp.qty) - avail).toLocaleString()}`
            : `${avail.toLocaleString()} avail`}
        </span>
      </div>
    </div>
  );
}

/* =========================================================================
   Inspector
   ========================================================================= */
interface InspectorProps {
  draft: Draft;
  setDraft: (updater: (d: Draft | null) => Draft | null) => void;
  supplier: Supplier;
  attMap: AttMap;
  allAtts: AttestationLike[];
  ledger: Ledger;
  onSubmit: (finalDraft: NumericDraft, hash: string, roll: Rollup) => void;
  onCancel: () => void;
}

export function Inspector({
  draft,
  setDraft,
  supplier,
  attMap,
  allAtts,
  ledger,
  onSubmit,
  onCancel,
}: InspectorProps) {
  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [hash, setHash] = useState<string | null>(null);
  const [hashing, setHashing] = useState(false);
  const [signing, setSigning] = useState(false);

  const nd = useMemo(() => numericDraft(draft), [draft]);
  const prospectiveMap = useMemo<AttMap>(
    () => ({ ...attMap, __draft__: nd }),
    [attMap, nd],
  );
  const roll = useMemo(() => ENGINE.rollup(nd, prospectiveMap), [nd, prospectiveMap]);
  // fingerprint of the signable payload — signature is valid only while unchanged
  const payloadKey = useMemo(() => ENGINE.canonicalize(ENGINE.payloadOf(nd)), [nd]);
  const signedKey = useRef<string | null>(null);
  const sigValid = draft.signed && signedKey.current === payloadKey;
  const checks = useMemo(
    () =>
      ENGINE.integrityChecks(nd, {
        supplier,
        attMap: prospectiveMap,
        allAtts: [...allAtts, nd],
      }),
    [nd, supplier, prospectiveMap, allAtts],
  );
  const worst = ENGINE.worstStatus(checks);

  function goNext() {
    const n = Math.min(STEPS.length - 1, step + 1);
    setStep(n);
    setMaxReached((m) => Math.max(m, n));
  }
  function set(patch: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
  }

  // recompute content hash whenever entering review/sign or the payload changes
  useEffect(() => {
    if (step < 3) return;
    let live = true;
    setHashing(true);
    ENGINE.contentHash(nd).then((h) => {
      if (live) {
        setHash(h);
        setHashing(false);
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, payloadKey]);

  async function doSign() {
    setSigning(true);
    const h = hash || (await ENGINE.contentHash(nd));
    const sig = await ENGINE.signEd25519(h.replace("sha256:", ""), supplier);
    signedKey.current = payloadKey;
    set({ signature: sig, signed: true, contentHash: h, signerFpr: supplier.fpr });
    setSigning(false);
    setStep(5);
    setMaxReached(5);
  }

  // step validity gates
  const declValid =
    draft.product.trim() && num(draft.qty) > 0 && !!draft.country && !!draft.type;
  const costsValid = num(draft.materialsCost) + num(draft.labourCost) > 0;
  const canNext = step === 1 ? !!declValid : step === 2 ? costsValid : true;

  const payloadStr = useMemo(() => ENGINE.canonicalize(ENGINE.payloadOf(nd)), [nd]);
  const prettyPayload = useMemo(
    () => JSON.stringify(ENGINE.payloadOf(nd), null, 2),
    [nd],
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--panel)",
      }}
    >
      {/* header */}
      <div style={{ padding: "14px 16px 12px", borderBottom: "1px solid var(--line)" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 14,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "var(--txt-1)",
                letterSpacing: "-0.01em",
              }}
            >
              Issue Attestation
            </div>
            <div className="mono" style={{ fontSize: 10, color: "var(--txt-dim)" }}>
              signer · {supplier.id} · {supplier.short}
            </div>
          </div>
          <button className="x-btn lg" onClick={onCancel} title="Discard draft">
            <Icon name="cross" size={13} />
          </button>
        </div>
        <Stepper step={step} setStep={setStep} maxReached={maxReached} />
      </div>

      {/* body (scroll) */}
      <div style={{ flex: 1, overflowY: "auto", padding: "16px" }} className="scroll">
        {step === 0 && (
          <div>
            <p className="hint">
              Select the upstream attestations this product consumes.{" "}
              <strong style={{ color: "var(--txt-2)" }}>Click any node on the canvas</strong> to
              add it. Raw-material producers may have no inputs.
            </p>
            {draft.inputs.length === 0 ? (
              <div className="empty">
                <Icon
                  name="node"
                  size={20}
                  style={{ color: "var(--txt-dim)", margin: "0 auto 8px" }}
                />
                No inputs selected yet.
                <br />
                Click upstream nodes in the graph.
              </div>
            ) : (
              draft.inputs.map((inp) => {
                const src = attMap[inp.ref];
                return src ? (
                  <InputRow
                    key={inp.ref}
                    inp={inp}
                    src={src}
                    ledger={ledger}
                    onQty={(ref, v) =>
                      set({
                        inputs: draft.inputs.map((x) =>
                          x.ref === ref ? { ...x, qty: num(v) } : x,
                        ),
                      })
                    }
                    onRemove={(ref) =>
                      set({ inputs: draft.inputs.filter((x) => x.ref !== ref) })
                    }
                  />
                ) : null;
              })
            )}
            {draft.inputs.length > 0 && (
              <div className="ksum">
                <span>
                  {draft.inputs.length} input{draft.inputs.length > 1 ? "s" : ""} referenced
                </span>
                <span className="mono">{roll.nodes.length - 1} upstream nodes in chain</span>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div>
            <Field label="Product / output name">
              <input
                className="inp"
                value={draft.product}
                placeholder="e.g. Propulsion Module"
                onChange={(e) => set({ product: e.target.value })}
                autoFocus
              />
            </Field>
            <Field label="Action type" hint="action_type">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {TYPES.map((ty) => (
                  <button
                    key={ty.v}
                    onClick={() => set({ type: ty.v, tier: ty.t })}
                    className="seg"
                    data-on={draft.type === ty.v}
                  >
                    <TypeChip tier={ty.t} />
                    {ty.label}
                  </button>
                ))}
              </div>
            </Field>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <Field label="Quantity produced">
                <input
                  className="inp mono"
                  type="number"
                  min="0"
                  value={draft.qty}
                  onChange={(e) => set({ qty: e.target.value })}
                  placeholder="0"
                />
              </Field>
              <Field label="Unit">
                <select
                  className="inp"
                  value={draft.unit}
                  onChange={(e) => set({ unit: e.target.value })}
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Country of work" hint="where the work happened">
              <select
                className="inp"
                value={draft.country}
                onChange={(e) => set({ country: e.target.value })}
              >
                {Object.values(COUNTRIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </Field>
            <button
              className="toggle"
              data-on={draft.subTransform}
              onClick={() => set({ subTransform: !draft.subTransform })}
            >
              <span
                style={{
                  width: 34,
                  height: 19,
                  borderRadius: 10,
                  background: draft.subTransform ? "var(--accent)" : "var(--panel-3)",
                  position: "relative",
                  flex: "none",
                  transition: "background .15s",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: 2,
                    left: draft.subTransform ? 17 : 2,
                    width: 15,
                    height: 15,
                    borderRadius: "50%",
                    background: "#fff",
                    transition: "left .15s",
                  }}
                />
              </span>
              <div style={{ textAlign: "left" }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--txt-1)" }}>
                  Substantial transformation
                </div>
                <div style={{ fontSize: 10, color: "var(--txt-dim)" }}>
                  This step changes the form or nature of the inputs.
                </div>
              </div>
            </button>
          </div>
        )}

        {step === 2 && (
          <div>
            <Field label="Direct materials cost" hint="material_cad">
              <div className="money-inp">
                <span>$</span>
                <input
                  className="inp mono"
                  type="number"
                  min="0"
                  value={draft.materialsCost}
                  onChange={(e) => set({ materialsCost: e.target.value })}
                  placeholder="0"
                />
              </div>
            </Field>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <Field label="Labour hours" hint="labour_hours">
                <input
                  className="inp mono"
                  type="number"
                  min="0"
                  step="0.5"
                  value={draft.labourHours}
                  onChange={(e) => set({ labourHours: e.target.value })}
                  placeholder="0"
                />
              </Field>
              <Field label="Labour cost" hint="labour_cost_cad">
                <div className="money-inp">
                  <span>$</span>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    value={draft.labourCost}
                    onChange={(e) => set({ labourCost: e.target.value })}
                    placeholder="0"
                  />
                </div>
              </Field>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                color: "var(--txt-dim)",
                padding: "4px 2px 14px",
                borderBottom: "1px solid var(--line)",
                marginBottom: 14,
              }}
            >
              <span>
                Direct cost added by this step
                {num(draft.labourHours) > 0 ? ` · ${num(draft.labourHours)} h` : ""}
              </span>
              <span className="mono" style={{ color: "var(--txt-1)", fontWeight: 600 }}>
                {money(num(draft.materialsCost) + num(draft.labourCost))}
              </span>
            </div>
            <ContentMeter pct={roll.caPct} designation={roll.designation} tier={roll.tier} />
            <div style={{ marginTop: 16 }}>
              <div className="sub-label">Cost attribution across chain</div>
              {Object.entries(roll.byCountry)
                .sort((a, b) => b[1] - a[1])
                .map(([cc, v]) => (
                  <div
                    key={cc}
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0" }}
                  >
                    <div style={{ width: 64 }}>
                      <Country code={cc} />
                    </div>
                    <div
                      style={{
                        flex: 1,
                        height: 6,
                        background: "var(--panel-3)",
                        borderRadius: 2,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${(v / roll.total) * 100}%`,
                          height: "100%",
                          background: cc === "CA" ? "var(--accent)" : "var(--txt-2)",
                        }}
                      />
                    </div>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10.5,
                        color: "var(--txt-2)",
                        width: 84,
                        textAlign: "right",
                      }}
                    >
                      {money(v)} · {((v / roll.total) * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <p className="hint">
              The signed payload is the{" "}
              <strong style={{ color: "var(--txt-2)" }}>canonical serialization</strong> of these
              fields (sorted keys, stable form). Its SHA-256 is the content address.
            </p>
            <div className="sub-label">Canonical payload</div>
            <pre className="code-block scroll">{prettyPayload}</pre>
            <div className="sub-label" style={{ marginTop: 14 }}>
              Content hash · SHA-256
            </div>
            <div className="hash-box">
              <Icon name="hash" size={13} style={{ color: "var(--accent)", flex: "none" }} />
              <span
                className="mono"
                style={{ fontSize: 11, wordBreak: "break-all", color: "var(--txt-1)" }}
              >
                {hashing ? "computing…" : hash || "—"}
              </span>
            </div>
            <div className="mono" style={{ fontSize: 10, color: "var(--txt-dim)", marginTop: 6 }}>
              canonical bytes: {new Blob([payloadStr]).size} · derived live with WebCrypto
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="sub-label">Signing identity</div>
            <div className="id-card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--txt-1)" }}>
                    {supplier.name}
                  </div>
                  <div className="mono" style={{ fontSize: 10, color: "var(--txt-dim)" }}>
                    {supplier.id} · {supplier.role}
                  </div>
                </div>
                <StatusDot status="verified" label="REGISTERED" />
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  marginTop: 10,
                  paddingTop: 10,
                  borderTop: "1px solid var(--line)",
                }}
              >
                <Icon name="key" size={13} style={{ color: "var(--accent)", flex: "none" }} />
                <span className="mono" style={{ fontSize: 10.5, color: "var(--txt-2)" }}>
                  {supplier.fpr}
                </span>
              </div>
            </div>
            <div className="hash-box" style={{ marginTop: 12 }}>
              <Icon name="hash" size={12} style={{ color: "var(--txt-dim)", flex: "none" }} />
              <span
                className="mono"
                style={{ fontSize: 10.5, wordBreak: "break-all", color: "var(--txt-dim)" }}
              >
                {hash || "—"}
              </span>
            </div>
            <button
              className="btn-primary"
              style={{ width: "100%", marginTop: 14 }}
              onClick={doSign}
              disabled={signing}
            >
              <Icon name="pen" size={14} />
              {signing ? "Signing…" : sigValid ? "Re-sign payload" : "Sign with Ed25519"}
            </button>
            {sigValid && draft.signature && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">
                  Ed25519 signature{" "}
                  <span style={{ color: "var(--warn)", fontWeight: 700 }}>· simulated</span>
                </div>
                <div
                  className="hash-box"
                  style={{ borderColor: "color-mix(in oklab, var(--ok) 35%, var(--line-2))" }}
                >
                  <Icon name="check" size={13} style={{ color: "var(--ok)", flex: "none" }} />
                  <span
                    className="mono"
                    style={{ fontSize: 10, wordBreak: "break-all", color: "var(--txt-2)" }}
                  >
                    {ENGINE.fmtSig(draft.signature)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div>
            <div className="sub-label">Integrity & verification</div>
            <div style={{ marginBottom: 14 }}>
              {checks.map((c) => (
                <CheckRow key={c.key} c={c} />
              ))}
            </div>
            <ContentMeter pct={roll.caPct} designation={roll.designation} tier={roll.tier} compact />
            <div className="ready-card" data-state={worst}>
              <Icon
                name={worst === "fail" ? "cross" : worst === "warn" ? "warn" : "shield"}
                size={16}
                style={{ color: statusColor(worst), flex: "none" }}
              />
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--txt-1)" }}>
                  {worst === "fail"
                    ? "Blocked — resolve failures"
                    : worst === "warn"
                      ? "Ready with warnings"
                      : "All checks passed"}
                </div>
                <div style={{ fontSize: 10.5, color: "var(--txt-dim)" }}>
                  {sigValid
                    ? "Signed payload verified against registry & upstream supply."
                    : "Sign the payload before submitting."}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* footer nav */}
      <div
        style={{
          padding: "12px 16px",
          borderTop: "1px solid var(--line)",
          display: "flex",
          gap: 8,
          alignItems: "center",
        }}
      >
        {step > 0 && (
          <button className="btn-ghost" onClick={() => setStep(step - 1)}>
            Back
          </button>
        )}
        <span style={{ flex: 1 }} />
        {step < 4 && (
          <button className="btn-primary" disabled={!canNext} onClick={goNext}>
            Continue
            <Icon name="arrow" size={13} />
          </button>
        )}
        {step === 4 && sigValid && (
          <button
            className="btn-primary"
            onClick={() => {
              setStep(5);
              setMaxReached(5);
            }}
          >
            Run checks
            <Icon name="arrow" size={13} />
          </button>
        )}
        {step === 5 && (
          <button
            className="btn-primary"
            disabled={worst === "fail" || !sigValid}
            onClick={() => hash && onSubmit(numericDraft(draft), hash, roll)}
          >
            <Icon name="shield" size={13} />
            Submit to chain
          </button>
        )}
      </div>
    </div>
  );
}

export default Inspector;
