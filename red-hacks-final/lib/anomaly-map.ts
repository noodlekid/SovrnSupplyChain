// Maps the backend's lean anomaly + designation onto the richer shapes this UI renders.
// Backend anomaly: { type, attestation_id?, details? }  →  UI Anomaly: + severity, title, supplier_id.

import type { Anomaly, AnomalySeverity, Designation } from "@/lib/purchaser/attestation-schema";

type BackendAnomaly = {
  type: string;
  attestation_id?: string | null;
  details?: string | null;
};

// Integrity failures are "critical" (chain is not trustworthy); statistical / soft signals are
// "warning" (flagged for an auditor to review, not an automatic rejection).
const META: Record<string, { severity: AnomalySeverity; title: string }> = {
  signature_invalid: { severity: "critical", title: "Signature failed verification" },
  signature_unknown_supplier: { severity: "critical", title: "Unrecognized supplier key" },
  parent_hash_mismatch: { severity: "critical", title: "Upstream attestation modified after signing" },
  mass_balance_violation: { severity: "critical", title: "Quantity exceeds upstream supply" },
  circular_reference: { severity: "critical", title: "Circular reference in chain" },
  dangling_parent: { severity: "critical", title: "Missing parent attestation" },
  replay_within_chain: { severity: "critical", title: "Duplicate attestation (replay)" },
  anchor_mismatch: { severity: "critical", title: "Anchor-registry content mismatch" },
  replay_cross_chain: { severity: "critical", title: "Cross-chain replay" },
  timestamp_inversion: { severity: "warning", title: "Timestamp out of order" },
  unit_mismatch: { severity: "warning", title: "Unit mismatch between tiers" },
  cost_anomaly: { severity: "warning", title: "Implausible labour cost" },
  transformation_implausible: { severity: "warning", title: "Implausible transformation" },
  t4_cost_outlier: { severity: "warning", title: "Cost outlier vs peers" },
  t4_labour_outlier: { severity: "warning", title: "Labour-hours outlier" },
  t4_origin_outlier: { severity: "warning", title: "Unusual country of origin" },
  t4_timing_outlier: { severity: "warning", title: "Irregular timestamp" },
};

function humanize(type: string): string {
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function mapAnomaly(a: BackendAnomaly, supplierId?: string): Anomaly {
  const meta = META[a.type] ?? { severity: "warning" as AnomalySeverity, title: humanize(a.type) };
  return {
    type: a.type,
    attestation_id: a.attestation_id ?? undefined,
    supplier_id: supplierId,
    severity: meta.severity,
    title: meta.title,
    detail: a.details ?? meta.title,
  };
}

// Backend designation is product_of_canada | made_in_canada | none. The UI adds two states:
// a broken chain can't be certified at all; "none" means it simply doesn't qualify.
export function mapDesignation(
  d: "product_of_canada" | "made_in_canada" | "none",
  chainValid: boolean,
): Designation {
  if (!chainValid) return "cannot_certify";
  if (d === "none") return "does_not_qualify";
  return d;
}
