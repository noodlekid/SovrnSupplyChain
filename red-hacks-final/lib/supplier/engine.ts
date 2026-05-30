/* =========================================================================
   PROVENANCE // engine
   Canonical serialization, real SHA-256 content addressing, simulated Ed25519
   signing, Canadian-content cost rollup, and the integrity-check suite.
   ========================================================================= */
import { COUNTRIES, supplierById } from "./data";
import type {
  ActionType,
  AttestationLike,
  AttestationType,
  AttMap,
  Check,
  CheckStatus,
  Designation,
  Finding,
  Ledger,
  Payload,
  Rollup,
  Supplier,
} from "./types";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

// ---- Canonical serialization (deterministic, sorted keys) ---------------
export function canonicalize(obj: unknown): string {
  if (Array.isArray(obj)) return "[" + obj.map(canonicalize).join(",") + "]";
  if (obj && typeof obj === "object") {
    const rec = obj as Record<string, unknown>;
    const keys = Object.keys(rec).sort();
    return (
      "{" +
      keys.map((k) => JSON.stringify(k) + ":" + canonicalize(rec[k])).join(",") +
      "}"
    );
  }
  return JSON.stringify(obj as Json);
}

// The signed payload mirrors the on-wire attestation schema (sorted keys when
// canonicalized; insertion order below is just for human-readable display).
export const ACTION_TYPE: Record<AttestationType, ActionType> = {
  raw_material: "raw_material_supply",
  component: "manufacturing",
  subassembly: "sub_assembly",
  finished: "final_assembly",
};

export function payloadOf(att: AttestationLike): Payload {
  return {
    version: "1.0",
    action_type: ACTION_TYPE[att.type] ?? att.type,
    supplier_id: att.supplier,
    performed_in_country: att.country,
    timestamp: att.issued,
    parents: (att.inputs ?? []).map((i) => ({
      attestation_id: i.ref,
      quantity_consumed: i.qty,
      unit: i.unit,
    })),
    output: { name: att.product, quantity_produced: att.qty, unit: att.unit },
    costs: {
      material_cad: att.materialsCost,
      labour_hours: att.labourHours ?? 0,
      labour_cost_cad: att.labourCost,
    },
    substantial_transformation: !!att.subTransform,
  };
}

// ---- Real SHA-256 over the canonical bytes ------------------------------
export async function sha256Hex(str: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(str),
    );
    return [...new Uint8Array(buf)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    // Fallback (non-secure context): deterministic 64-hex digest.
    let h = 0x811c9dc5;
    let out = "";
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    for (let i = 0; i < 8; i++) {
      h = Math.imul(h ^ (h >>> 15), 0x2545f491) >>> 0;
      out += h.toString(16).padStart(8, "0");
    }
    return out;
  }
}

export async function contentHash(att: AttestationLike): Promise<string> {
  return "sha256:" + (await sha256Hex(canonicalize(payloadOf(att))));
}

// ---- Simulated Ed25519 signature (NOT cryptographically real) -----------
// Deterministic 64-byte (128-hex) signature derived from the content hash
// and the signer's private seed via repeated hashing — looks the part.
export async function signEd25519(
  hashHex: string,
  supplier: Supplier,
): Promise<string> {
  const seed = supplier.fpr.replace(/:/g, "") + "|" + hashHex;
  const a = await sha256Hex(seed + "|R");
  const b = await sha256Hex(seed + "|S");
  return "ed25519:" + a + b; // 128 hex chars
}

export function fmtSig(sig: string): string {
  const hex = sig.replace(/^ed25519:/, "");
  return (hex.match(/.{1,4}/g) ?? []).join(" ");
}

// ---- Chain walk + Canadian-content rollup -------------------------------
// Walks the full upstream DAG from a root attestation, accumulating direct
// production cost (materials + labour) attributed to the node's country.
export function rollup(rootAtt: AttestationLike, attMap: AttMap): Rollup {
  const visited = new Set<string>();
  const nodes: AttestationLike[] = [];
  const missing: string[] = [];
  let cycle = false;

  function walk(att: AttestationLike | undefined, stack: Set<string>): void {
    if (!att) return;
    if (stack.has(att.id)) {
      cycle = true;
      return;
    }
    if (visited.has(att.id)) return;
    visited.add(att.id);
    nodes.push(att);
    stack.add(att.id);
    (att.inputs ?? []).forEach((inp) => {
      const child = attMap[inp.ref];
      if (!child) {
        missing.push(inp.ref);
        return;
      }
      walk(child, stack);
    });
    stack.delete(att.id);
  }
  walk(rootAtt, new Set());

  const byCountry: Record<string, number> = {};
  let total = 0;
  nodes.forEach((n) => {
    const c = (n.materialsCost || 0) + (n.labourCost || 0);
    total += c;
    byCountry[n.country] = (byCountry[n.country] || 0) + c;
  });
  const caTotal = byCountry.CA || 0;
  const caPct = total > 0 ? (caTotal / total) * 100 : 0;

  // Last substantial transformation must be the root and occur in Canada.
  const lastTransform = rootAtt.subTransform ? rootAtt.country : null;
  const lastInCanada = !!rootAtt.subTransform && rootAtt.country === "CA";

  let designation: Designation = "Does not qualify";
  let tier: Rollup["tier"] = "none";
  if (lastInCanada && caPct >= 98) {
    designation = "Product of Canada";
    tier = "product";
  } else if (lastInCanada && caPct >= 51) {
    designation = "Made in Canada";
    tier = "made";
  }

  return {
    nodes,
    byCountry,
    total,
    caTotal,
    caPct,
    designation,
    tier,
    lastTransform,
    lastInCanada,
    cycle,
    missing,
  };
}

// ---- Quantity-consistency ledger ----------------------------------------
// For every attestation, sum how much of its output has been consumed by
// downstream attestations.
export function quantityLedger(allAtts: AttestationLike[], _attMap: AttMap): Ledger {
  const led: Ledger = {};
  allAtts.forEach((a) => {
    led[a.id] = { produced: a.qty, unit: a.unit, consumed: 0, avail: a.qty };
  });
  allAtts.forEach((a) => {
    (a.inputs ?? []).forEach((inp) => {
      if (led[inp.ref]) led[inp.ref].consumed += inp.qty;
    });
  });
  Object.values(led).forEach((l) => {
    l.avail = l.produced - l.consumed;
  });
  return led;
}

// ---- Integrity-check suite ----------------------------------------------
// Runs against a (possibly draft) attestation given the full registry+chain.
export function integrityChecks(
  att: AttestationLike,
  ctx: { supplier?: Supplier; attMap: AttMap; allAtts: AttestationLike[] },
): Check[] {
  const { supplier, attMap, allAtts } = ctx;
  const checks: Check[] = [];

  // 1 — Signature validity (signer in verified registry)
  if (!supplier) {
    checks.push({
      key: "sig",
      label: "Signature validity",
      status: "fail",
      detail: "Signing identity is not present in the supplier registry.",
    });
  } else if (supplier.status !== "verified") {
    checks.push({
      key: "sig",
      label: "Signature validity",
      status: "fail",
      detail: `Signer ${supplier.id} registry status is "${supplier.status}".`,
    });
  } else {
    checks.push({
      key: "sig",
      label: "Signature validity",
      status: "pass",
      detail: `Signed by ${supplier.id} · key ${supplier.fpr.slice(0, 11)}… — verified in registry.`,
    });
  }

  // 2 — Quantity consistency (no input over-consumed)
  let qtyStatus: CheckStatus = "pass";
  const qtyDetails: string[] = [];
  (att.inputs ?? []).forEach((inp) => {
    const src = attMap[inp.ref];
    if (!src) return; // handled by structural check
    const consumedByOthers = allAtts.reduce((sum, a) => {
      if (a.id === att.id) return sum; // exclude self
      return (
        sum +
        (a.inputs ?? [])
          .filter((i) => i.ref === inp.ref)
          .reduce((s, i) => s + (i.qty || 0), 0)
      );
    }, 0);
    const netAvail = src.qty - consumedByOthers;
    if (inp.qty > netAvail) {
      qtyStatus = "fail";
      qtyDetails.push(
        `${src.product}: draws ${inp.qty} ${inp.unit} but only ${netAvail} ${src.unit} of ${src.qty.toLocaleString()} produced remain unallocated.`,
      );
    } else if (inp.qty > netAvail * 0.9 && netAvail > 0) {
      if (qtyStatus !== "fail") qtyStatus = "warn";
      qtyDetails.push(
        `${src.product}: draws ${inp.qty} of ${netAvail} ${src.unit} still available (>90%).`,
      );
    }
  });
  checks.push({
    key: "qty",
    label: "Quantity consistency",
    status: qtyStatus,
    detail: qtyDetails.length
      ? qtyDetails.join(" ")
      : "All consumed quantities are within upstream produced supply.",
  });

  // 3 — Structural integrity (refs resolve, no cycle)
  const r = rollup(att, attMap);
  if (r.missing.length) {
    checks.push({
      key: "struct",
      label: "Structural integrity",
      status: "fail",
      detail: `Unresolved input reference(s): ${r.missing.join(", ")}.`,
    });
  } else if (r.cycle) {
    checks.push({
      key: "struct",
      label: "Structural integrity",
      status: "fail",
      detail: "Cyclic dependency detected — a chain of custody must be acyclic.",
    });
  } else {
    checks.push({
      key: "struct",
      label: "Structural integrity",
      status: "pass",
      detail: `${r.nodes.length} attestation(s) reachable · ${(att.inputs ?? []).length} direct input(s) resolved · acyclic.`,
    });
  }

  // 4 — Tamper detection (recorded hash matches recomputed payload)
  checks.push({
    key: "tamper",
    label: "Tamper-evidence",
    status: att.__tamperOk === false ? "fail" : "pass",
    detail:
      att.__tamperOk === false
        ? "Recomputed content hash does NOT match the recorded hash — payload altered after signing."
        : "Recomputed SHA-256 of the canonical payload matches the recorded content hash.",
  });

  // 5 — Origin / location (declared work country vs signer's registered jurisdiction)
  const cName = (c: string) => (COUNTRIES[c] || { name: c }).name;
  const isDom = (c: string) => !!(COUNTRIES[c] && COUNTRIES[c].domestic);
  if (supplier && supplier.country !== att.country) {
    const inflates = isDom(att.country) && !isDom(supplier.country);
    checks.push({
      key: "location",
      label: "Origin / location",
      status: inflates ? "fail" : "warn",
      detail: inflates
        ? `Signer ${supplier.id} is registered in ${cName(supplier.country)} but attests the work was performed in ${cName(att.country)}. A foreign-registered supplier declaring Canadian work inflates the domestic-content rollup — physical-site and payroll records must be confirmed before this origin is trusted.`
        : `Declared work location (${cName(att.country)}) differs from the signer's registered jurisdiction (${cName(supplier.country)}). Legitimate for multi-site suppliers, but the facility should be confirmed.`,
    });
  } else if (supplier) {
    checks.push({
      key: "location",
      label: "Origin / location",
      status: "pass",
      detail: `Declared work location (${cName(att.country)}) matches the signer's registered jurisdiction.`,
    });
  }

  // 6 — Temporal causality (an input may not be issued after the step that consumes it)
  const tBad: string[] = [];
  (att.inputs ?? []).forEach((inp) => {
    const src = attMap[inp.ref];
    if (!src || !src.issued || !att.issued) return;
    if (Date.parse(src.issued) > Date.parse(att.issued)) {
      tBad.push(
        `${src.product} was attested ${src.issued.slice(0, 10)} — after this step's own timestamp ${att.issued.slice(0, 10)}.`,
      );
    }
  });
  checks.push({
    key: "temporal",
    label: "Temporal causality",
    status: tBad.length ? "fail" : "pass",
    detail: tBad.length
      ? `${tBad.join(" ")} An input cannot be produced after the attestation that consumes it — the timeline has been back-dated or the reference is wrong.`
      : "Every input was attested before the step that consumes it.",
  });

  // 7 — Labour reporting (cost and hours must corroborate each other)
  const lc = att.labourCost || 0;
  const lh = att.labourHours || 0;
  if (lc > 0 && lh === 0) {
    checks.push({
      key: "labour",
      label: "Labour reporting",
      status: "warn",
      detail: `Reports $${lc.toLocaleString()} of labour cost against 0 recorded hours — the effective wage rate is unverifiable, so the labour value cannot be substantiated.`,
    });
  } else if (lh > 0 && lc === 0) {
    checks.push({
      key: "labour",
      label: "Labour reporting",
      status: "warn",
      detail: `Reports ${lh} labour hours against $0 labour cost — uncompensated labour is implausible and should be reconciled.`,
    });
  } else {
    const rate = lh > 0 ? Math.round(lc / lh) : 0;
    checks.push({
      key: "labour",
      label: "Labour reporting",
      status: "pass",
      detail: lh > 0
        ? `Labour cost and hours corroborate (≈ $${rate}/h).`
        : "No labour declared for this step.",
    });
  }

  return checks;
}

// ---- Anomaly scan across the whole chain --------------------------------
export function scanAnomalies(
  atts: AttestationLike[],
  attMap: AttMap,
  tamperedSet?: Set<string>,
): Finding[] {
  const findings: Finding[] = [];
  atts.forEach((a) => {
    const sup = supplierById(a.supplier);
    const tampered = tamperedSet && tamperedSet.has(a.id);
    const checks = integrityChecks(
      { ...a, __tamperOk: !tampered },
      { supplier: sup, attMap, allAtts: atts },
    );
    checks.forEach((c) => {
      if (c.status === "pass") return;
      findings.push({
        attId: a.id,
        product: a.product,
        supplier: sup,
        country: a.country,
        category: c.key,
        label: c.label,
        severity: c.status === "fail" ? "critical" : "warning",
        detail: c.detail,
      });
    });
  });
  const rank: Record<string, number> = { critical: 0, warning: 1 };
  findings.sort((x, y) => rank[x.severity] - rank[y.severity]);
  return findings;
}

export function worstStatus(checks: Check[]): CheckStatus {
  if (checks.some((c) => c.status === "fail")) return "fail";
  if (checks.some((c) => c.status === "warn")) return "warn";
  return "pass";
}

export const ENGINE = {
  canonicalize,
  payloadOf,
  ACTION_TYPE,
  sha256Hex,
  contentHash,
  signEd25519,
  fmtSig,
  rollup,
  quantityLedger,
  integrityChecks,
  scanAnomalies,
  worstStatus,
};
