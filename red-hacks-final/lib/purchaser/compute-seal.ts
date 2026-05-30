// Pure functions that turn the raw verification payload (purchaser summary +
// supplier attestation chain) into the view model the Seal UI renders.
//
// Everything derived here — country cost split, tier ordering, signature
// tallies, terminal step — is computed from the attestation chain so the UI
// stays correct no matter what the backend returns.

import type {
  Anomaly,
  Designation,
  SupplierAttestation,
  VerificationPayload,
} from "./attestation-schema";

const CANADA_CODE = "CA";

const COUNTRY_NAMES: Record<string, string> = {
  CA: "Canada",
  US: "United States",
  FR: "France",
  CN: "China",
  JP: "Japan",
  DE: "Germany",
  GB: "United Kingdom",
  MX: "Mexico",
  KR: "South Korea",
  TW: "Taiwan",
  IT: "Italy",
  IN: "India",
};

const DESIGNATION_LABELS: Record<Designation, string> = {
  product_of_canada: "Product of Canada",
  made_in_canada: "Made in Canada",
  does_not_qualify: "Does Not Qualify",
  cannot_certify: "Cannot Certify",
};

const TIER_NAMES = [
  "Raw materials",
  "Components",
  "Subassembly",
  "Final assembly",
];

export type CountrySlice = {
  code: string;
  country: string;
  amount: number;
  /** Fraction of grand total, 0..1. */
  pct: number;
  isCanadian: boolean;
};

export type ChainNode = {
  attestation: SupplierAttestation;
  /** 1-indexed tier derived from dependency depth. */
  tier: number;
  tierName: string;
  cost: number;
  signatureValid: boolean;
  anomaly: Anomaly | null;
  isTerminal: boolean;
};

export type ChainTier = {
  tier: number;
  name: string;
  nodes: ChainNode[];
};

export type SealViewModel = {
  productId: string;
  productName: string;
  designation: Designation;
  designationLabel: string;
  canadianContentPercent: number;
  isVoid: boolean;
  chainValid: boolean;
  anomalies: Anomaly[];
  byCountry: CountrySlice[];
  materialsTotal: number;
  labourTotal: number;
  grandTotal: number;
  signaturesTotal: number;
  signaturesValid: number;
  lastTransformationCountry: string;
  lastTransformationInCanada: boolean;
  nodes: ChainNode[];
  tiers: ChainTier[];
};

export function countryName(code: string): string {
  return COUNTRY_NAMES[code] ?? code;
}

export function designationLabel(designation: Designation): string {
  return DESIGNATION_LABELS[designation] ?? "Cannot Certify";
}

export function tierName(tier: number): string {
  return TIER_NAMES[tier - 1] ?? `Tier ${tier}`;
}

export function attestationCost(attestation: SupplierAttestation): number {
  return attestation.costs.material_cad + attestation.costs.labour_cost_cad;
}

export function formatCad(amount: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPercent(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

// Longest dependency path from a root (no parents) to this attestation. Used to
// place each step into a tier so the chain reads root -> final assembly.
function computeDepths(attestations: SupplierAttestation[]): Map<string, number> {
  const byId = new Map(attestations.map((a) => [a.attestation_id, a]));
  const depths = new Map<string, number>();

  const visit = (id: string, seen: Set<string>): number => {
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    const node = byId.get(id);
    if (!node || node.parents.length === 0 || seen.has(id)) {
      depths.set(id, 0);
      return 0;
    }
    seen.add(id);
    const depth =
      1 + Math.max(...node.parents.map((p) => visit(p, new Set(seen))));
    depths.set(id, depth);
    return depth;
  };

  attestations.forEach((a) => visit(a.attestation_id, new Set()));
  return depths;
}

export function computeSealViewModel(
  payload: VerificationPayload,
): SealViewModel {
  const { summary, attestations } = payload;

  const anomaliesByAttestation = new Map<string, Anomaly>();
  for (const anomaly of summary.anomalies) {
    if (anomaly.attestation_id) {
      anomaliesByAttestation.set(anomaly.attestation_id, anomaly);
    }
  }

  // Attestations referenced by an integrity/signature anomaly are treated as
  // having a failed signature for the demo.
  const failedSignatureIds = new Set(
    summary.anomalies
      .filter((a) => a.type === "integrity" || a.type === "signature")
      .map((a) => a.attestation_id)
      .filter((id): id is string => Boolean(id)),
  );

  const referencedAsParent = new Set(
    attestations.flatMap((a) => a.parents),
  );

  const depths = computeDepths(attestations);
  const maxDepth = Math.max(0, ...Array.from(depths.values()));

  let materialsTotal = 0;
  let labourTotal = 0;
  const countryMap = new Map<string, CountrySlice>();

  const nodes: ChainNode[] = attestations.map((attestation) => {
    const cost = attestationCost(attestation);
    materialsTotal += attestation.costs.material_cad;
    labourTotal += attestation.costs.labour_cost_cad;

    const code = attestation.performed_in_country;
    const existing = countryMap.get(code);
    if (existing) {
      existing.amount += cost;
    } else {
      countryMap.set(code, {
        code,
        country: countryName(code),
        amount: cost,
        pct: 0,
        isCanadian: code === CANADA_CODE,
      });
    }

    const depth = depths.get(attestation.attestation_id) ?? 0;
    const tier = depth + 1;
    const isTerminal = !referencedAsParent.has(attestation.attestation_id);

    return {
      attestation,
      tier,
      tierName: tierName(isTerminal ? maxDepth + 1 : tier),
      cost,
      signatureValid: !failedSignatureIds.has(attestation.attestation_id),
      anomaly: anomaliesByAttestation.get(attestation.attestation_id) ?? null,
      isTerminal,
    };
  });

  const grandTotal = materialsTotal + labourTotal;

  const byCountry = Array.from(countryMap.values())
    .map((slice) => ({
      ...slice,
      pct: grandTotal > 0 ? slice.amount / grandTotal : 0,
    }))
    // Canadian slice first, then by descending amount.
    .sort((a, b) => {
      if (a.isCanadian !== b.isCanadian) return a.isCanadian ? -1 : 1;
      return b.amount - a.amount;
    });

  const terminal = nodes.find((n) => n.isTerminal) ?? nodes.at(-1);
  const terminalCode = terminal?.attestation.performed_in_country ?? CANADA_CODE;

  const tiersMap = new Map<number, ChainNode[]>();
  for (const node of nodes) {
    const key = node.isTerminal ? maxDepth + 1 : node.tier;
    const list = tiersMap.get(key) ?? [];
    list.push(node);
    tiersMap.set(key, list);
  }
  const tiers: ChainTier[] = Array.from(tiersMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([tier, tierNodes]) => ({
      tier,
      name: tierName(tier),
      nodes: tierNodes,
    }));

  const isVoid = !summary.chain_valid || summary.anomalies.length > 0;

  return {
    productId: summary.product_attestation_id,
    productName: terminal?.attestation.output.name ?? "Unknown product",
    designation: summary.designation,
    designationLabel: designationLabel(summary.designation),
    canadianContentPercent: summary.canadian_content_percentage,
    isVoid,
    chainValid: summary.chain_valid,
    anomalies: summary.anomalies,
    byCountry,
    materialsTotal,
    labourTotal,
    grandTotal,
    signaturesTotal: nodes.length,
    signaturesValid: nodes.filter((n) => n.signatureValid).length,
    lastTransformationCountry: countryName(terminalCode),
    lastTransformationInCanada: terminalCode === CANADA_CODE,
    nodes,
    tiers,
  };
}
