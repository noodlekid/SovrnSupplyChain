"use client";
/* =========================================================================
   PROVENANCE // right-rail: node detail + verification
   ========================================================================= */
import { useEffect, useMemo, useState } from "react";

import { supplierById } from "@/lib/supplier/data";
import { ENGINE } from "@/lib/supplier/engine";
import type { Attestation, AttestationLike, AttMap } from "@/lib/supplier/types";

import { CheckRow } from "./CheckRow";
import {
  ContentMeter,
  Country,
  Icon,
  money,
  StatusDot,
  TIER_META,
  tierNo,
  TypeChip,
} from "./primitives";

interface NodeDetailProps {
  att: Attestation;
  attMap: AttMap;
  allAtts: AttestationLike[];
  onFocusRef: (ref: string) => void;
  onTamper: () => void;
  tampered: boolean;
  canTamper: boolean;
}

export function NodeDetail({
  att,
  attMap,
  allAtts,
  onFocusRef,
  onTamper,
  tampered,
  canTamper,
}: NodeDetailProps) {
  const [hash, setHash] = useState<string | undefined>(att.contentHash);
  const [sig, setSig] = useState<string | null>(null);
  const sup = supplierById(att.supplier);

  useEffect(() => {
    let live = true;
    ENGINE.contentHash(att).then((h) => {
      if (!live) return;
      setHash(h);
      if (sup) {
        ENGINE.signEd25519(h.replace("sha256:", ""), sup).then((s) => {
          if (live) setSig(s);
        });
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [att.id]);

  const roll = useMemo(() => ENGINE.rollup(att, attMap), [att, attMap]);
  const checks = useMemo(
    () =>
      ENGINE.integrityChecks(
        { ...att, __tamperOk: !tampered },
        { supplier: sup, attMap, allAtts },
      ),
    [att, attMap, allAtts, tampered, sup],
  );
  const worst = ENGINE.worstStatus(checks);
  const ledger = useMemo(() => ENGINE.quantityLedger(allAtts, attMap), [allAtts, attMap]);
  const led = ledger[att.id];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
          <TypeChip tier={att.tier} />
          <span className="mono" style={{ fontSize: 9.5, color: "var(--txt-dim)" }}>
            TIER {tierNo(att.tier)}
          </span>
          <span style={{ flex: 1 }} />
          <StatusDot
            status={worst === "pass" ? "verified" : worst}
            label={worst === "pass" ? "VERIFIED" : worst.toUpperCase()}
          />
        </div>
        <div
          style={{
            fontSize: 16,
            fontWeight: 700,
            color: "var(--txt-1)",
            letterSpacing: "-0.01em",
          }}
        >
          {att.product}
        </div>
        <div className="mono" style={{ fontSize: 10.5, color: "var(--txt-dim)", marginTop: 2 }}>
          {att.id}
        </div>
      </div>

      <div className="scroll" style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
        <div className="fact-grid">
          <div>
            <span>Supplier</span>
            <b>{sup?.name}</b>
          </div>
          <div>
            <span>Registry ID</span>
            <b className="mono">{sup?.id}</b>
          </div>
          <div>
            <span>Action type</span>
            <b className="mono">{ENGINE.ACTION_TYPE[att.type] ?? att.type}</b>
          </div>
          <div>
            <span>Country of work</span>
            <b>
              <Country code={att.country} withName />
            </b>
          </div>
          <div>
            <span>Output</span>
            <b className="mono">
              {att.qty.toLocaleString()} {att.unit}
            </b>
          </div>
          <div>
            <span>Substantial transf.</span>
            <b>{att.subTransform ? "Yes" : "No"}</b>
          </div>
          <div>
            <span>Materials</span>
            <b className="mono">{money(att.materialsCost)}</b>
          </div>
          <div>
            <span>Labour</span>
            <b className="mono">{money(att.labourCost)}</b>
          </div>
          <div>
            <span>Labour hours</span>
            <b className="mono">{att.labourHours != null ? att.labourHours + " h" : "—"}</b>
          </div>
          <div>
            <span>Output allocated</span>
            <b className="mono">
              {led ? `${led.consumed.toLocaleString()} / ${led.produced.toLocaleString()}` : "—"}
            </b>
          </div>
        </div>

        {att.inputs.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="sub-label">
              Consumes {att.inputs.length} input{att.inputs.length > 1 ? "s" : ""}
            </div>
            {att.inputs.map((inp) => {
              const s = attMap[inp.ref];
              return (
                <button key={inp.ref} className="ref-chip" onClick={() => onFocusRef(inp.ref)}>
                  <Icon
                    name="arrow"
                    size={12}
                    style={{ color: "var(--txt-dim)", transform: "rotate(180deg)" }}
                  />
                  <span
                    style={{
                      flex: 1,
                      textAlign: "left",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {s ? (
                      s.product
                    ) : (
                      <span style={{ color: "var(--bad)" }}>missing: {inp.ref}</span>
                    )}
                  </span>
                  <span className="mono" style={{ fontSize: 10, color: "var(--txt-dim)" }}>
                    {inp.qty} {inp.unit}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
          <ContentMeter pct={roll.caPct} designation={roll.designation} tier={roll.tier} compact />
        </div>

        <div className="sub-label" style={{ marginTop: 16 }}>
          Content hash · SHA-256
        </div>
        <div className="hash-box">
          <Icon name="hash" size={12} style={{ color: "var(--accent)", flex: "none" }} />
          <span
            className="mono"
            style={{
              fontSize: 10,
              wordBreak: "break-all",
              color: tampered ? "var(--bad)" : "var(--txt-2)",
            }}
          >
            {hash || "…"}
          </span>
        </div>
        <div className="sub-label" style={{ marginTop: 10 }}>
          Signature · Ed25519{" "}
          <span style={{ color: "var(--warn)", fontWeight: 700 }}>· simulated</span>
        </div>
        <div className="hash-box">
          <Icon name="key" size={12} style={{ color: "var(--txt-dim)", flex: "none" }} />
          <span
            className="mono"
            style={{ fontSize: 9.5, wordBreak: "break-all", color: "var(--txt-dim)" }}
          >
            {sig ? ENGINE.fmtSig(sig) : "…"}
          </span>
        </div>

        <div className="sub-label" style={{ marginTop: 16 }}>
          Integrity checks
        </div>
        {checks.map((c) => (
          <CheckRow key={c.key} c={c} />
        ))}
      </div>

      {canTamper && (
        <div
          style={{
            padding: "10px 16px",
            borderTop: "1px solid var(--line)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ fontSize: 10.5, color: "var(--txt-dim)", lineHeight: 1.3 }}>
            Simulate a post-signing edit to test tamper-evidence
          </div>
          <button className="toggle-sm" data-on={tampered} onClick={onTamper}>
            {tampered ? "Tampered" : "Tamper"}
          </button>
        </div>
      )}
    </div>
  );
}

export default NodeDetail;
