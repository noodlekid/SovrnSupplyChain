// HARDCODED DEMO DATA — replace with the backend verification response later.
//
// `getSealVerification(productId)` is the single seam the frontend depends on.
// To wire the real API, replace its body with something like:
//
//   const res = await fetch(`/api/verify/${productId}`)
//   return (await res.json()) as VerificationPayload
//
// The shapes below match the production payload exactly (see attestation-schema.ts),
// so swapping the source requires no UI changes.

import type {
  Anomaly,
  PurchaserSummary,
  SupplierAttestation,
  VerificationPayload,
} from "./attestation-schema";

// Sample product: a tactical reconnaissance drone assembled in Canada from a mix
// of Canadian and foreign-supplied parts (Canada 50% / China 30% content split).
const ATTESTATIONS: SupplierAttestation[] = [
  {
    attestation_id: "att-anchor-0001",
    version: "1.0",
    supplier_id: "sup-porcher",
    timestamp: "2026-03-06T09:00:00Z",
    action_type: "raw_material_supply",
    performed_in_country: "FR",
    parents: [],
    output: { name: "Carbon-Fiber Airframe Sheet", quantity_produced: 8.0, unit: "m2" },
    costs: { material_cad: 140.0, labour_hours: 1.0, labour_cost_cad: 20.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "DdFl42bZO0UxXeQiH4RZtyaIjmuboJd11r7cgX2nn+O8esEizeE2TGtm0y9KKTGHZ6oNGs5Jx+zfpqbowZCRDQ==",
    },
  },
  {
    attestation_id: "att-anchor-0002",
    version: "1.0",
    supplier_id: "sup-falltech",
    timestamp: "2026-03-07T11:30:00Z",
    action_type: "raw_material_supply",
    performed_in_country: "US",
    parents: [],
    output: {
      name: "Lithium-Polymer Battery Pack",
      quantity_produced: 1.0,
      unit: "pack",
    },
    costs: { material_cad: 200.0, labour_hours: 2.0, labour_cost_cad: 40.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "9pQk2sVr0aZbXcE4hY7tNuW1mLpD8fGjHiKoQrSt3vUw5xYz6AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AB==",
    },
  },
  {
    attestation_id: "att-anchor-0003",
    version: "1.0",
    supplier_id: "sup-yangtze",
    timestamp: "2026-03-08T03:10:00Z",
    action_type: "raw_material_supply",
    performed_in_country: "CN",
    parents: [],
    output: { name: "Brushless Drive Motor Set", quantity_produced: 4.0, unit: "ea" },
    costs: { material_cad: 540.0, labour_hours: 3.0, labour_cost_cad: 60.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "Lk3Jh9Gf2Ds1Aq0Zx8Cv7Bn6Mw5Tr4Yu3Ip2Op1As0Df9Gh8Jk7Lz6Xc5Vb4Nm3Qw2Er1Ty0Ui9Op8As7Df6==",
    },
  },
  {
    attestation_id: "att-anchor-0004",
    version: "1.0",
    supplier_id: "sup-maplethread",
    timestamp: "2026-03-09T14:45:00Z",
    action_type: "raw_material_supply",
    performed_in_country: "CA",
    parents: [],
    output: { name: "Aluminum Airframe Stock", quantity_produced: 1.0, unit: "set" },
    costs: { material_cad: 100.0, labour_hours: 1.0, labour_cost_cad: 20.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "Mn4Bv6Cx8Zs2Aq1Wd3Ef5Gh7Jk9Lp0Oi2Uy4Tr6Ew8Qz0Xc1Vb3Nm5Ka7Sd9Fg1Hj3Kl5Mn7Bv9Cx2Zs4Aq6==",
    },
  },
  {
    attestation_id: "att-anchor-0005",
    version: "1.0",
    supplier_id: "sup-laurentian-lines",
    timestamp: "2026-03-12T10:20:00Z",
    action_type: "component_fabrication",
    performed_in_country: "CA",
    parents: ["att-anchor-0004"],
    output: { name: "Machined Landing Gear", quantity_produced: 1.0, unit: "set" },
    costs: { material_cad: 60.0, labour_hours: 4.0, labour_cost_cad: 120.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "Po9Iu7Yt5Re3Wq1As2Df4Gh6Jk8Lz0Xc9Vb7Nm5Ka3Sd1Fg2Hj4Kl6Mn8Bv0Cx1Zs3Aq5Wd7Ef9Gh2Jk4Lp6==",
    },
  },
  {
    attestation_id: "att-anchor-0006",
    version: "1.0",
    supplier_id: "sup-borealis-canopy",
    timestamp: "2026-03-15T16:05:00Z",
    action_type: "component_fabrication",
    performed_in_country: "CA",
    parents: ["att-anchor-0001", "att-anchor-0004"],
    output: { name: "Carbon Fuselage Shell", quantity_produced: 1.0, unit: "ea" },
    costs: { material_cad: 80.0, labour_hours: 7.0, labour_cost_cad: 140.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "Zx8Cv6Bn4Mw2Tr0Yu1Ip3Op5As7Df9Gh1Jk3Lz5Xc7Vb9Nm0Qw2Er4Ty6Ui8Op0As1Df3Gh5Jk7Lz9Xc2Vb4==",
    },
  },
  {
    attestation_id: "att-anchor-0007",
    version: "1.0",
    supplier_id: "sup-prairie-rigging",
    timestamp: "2026-03-17T13:25:00Z",
    action_type: "subassembly_integration",
    performed_in_country: "CA",
    parents: ["att-anchor-0005", "att-anchor-0006"],
    output: {
      name: "Airframe & Propulsion Subassembly",
      quantity_produced: 1.0,
      unit: "ea",
    },
    costs: { material_cad: 40.0, labour_hours: 8.0, labour_cost_cad: 160.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "Bv5Cx7Zs9Aq0Wd2Ef4Gh6Jk8Lp1Oi3Uy5Tr7Ew9Qz1Xc3Vb5Nm7Ka9Sd0Fg2Hj4Kl6Mn8Bv0Cx2Zs4Aq6Wd8==",
    },
  },
  {
    // Terminal attestation — its id is the product anchor id.
    attestation_id: "att-anchor-0012",
    version: "1.0",
    supplier_id: "sup-northwind-rigging",
    timestamp: "2026-03-18T09:40:00Z",
    action_type: "final_assembly",
    performed_in_country: "CA",
    parents: ["att-anchor-0002", "att-anchor-0003", "att-anchor-0007"],
    output: {
      name: "Tactical Reconnaissance Drone",
      quantity_produced: 1.0,
      unit: "ea",
    },
    costs: { material_cad: 80.0, labour_hours: 6.0, labour_cost_cad: 200.0 },
    signature: {
      algorithm: "ed25519",
      value:
        "Aq6Wd8Ef0Gh2Jk4Lp6Oi8Uy0Tr2Ew4Qz6Xc8Vb0Nm1Ka3Sd5Fg7Hj9Kl1Mn3Bv5Cx7Zs9Aq0Wd2Ef4Gh6Jk8==",
    },
  },
];

// Demo product ids. The scan screen routes to one of these; the getter below
// maps them to the matching payload. These go away once a real QR provides the id.
export const VERIFIED_PRODUCT_ID = "att-anchor-0012";
export const TAMPERED_PRODUCT_ID = "att-anchor-void";

const VALID_SUMMARY: PurchaserSummary = {
  product_attestation_id: VERIFIED_PRODUCT_ID,
  canadian_content_percentage: 50.0,
  designation: "made_in_canada",
  chain_valid: true,
  anomalies: [],
};

const VALID_PAYLOAD: VerificationPayload = {
  summary: VALID_SUMMARY,
  attestations: ATTESTATIONS,
};

// Tampered scenario — same chain, two injected attacks. Reaching this proves the
// void path: the result page swaps to its VOID + anomalies layout.
const TAMPERED_ANOMALIES: Anomaly[] = [
  {
    attestation_id: "att-anchor-0006",
    supplier_id: "sup-borealis-canopy",
    type: "location",
    severity: "critical",
    title: "Location spoofing",
    detail:
      "The company claimed a Canadian origin, but the attestation was signed from a Chinese ISP. The declared location does not match the network origin of the signing request.",
  },
  {
    attestation_id: "att-anchor-0003",
    supplier_id: "sup-yangtze",
    type: "origin",
    severity: "warning",
    title: "Component sourced from adversary nation",
    detail:
      "A critical drone component (brushless drive motors) originates from an adversary nation, in breach of procurement restrictions.",
  },
];

const TAMPERED_PAYLOAD: VerificationPayload = {
  summary: {
    product_attestation_id: "att-anchor-0012",
    canadian_content_percentage: 50.0,
    designation: "cannot_certify",
    chain_valid: false,
    anomalies: TAMPERED_ANOMALIES,
  },
  attestations: ATTESTATIONS,
};

function isVoidRequest(productId: string): boolean {
  const id = productId.toLowerCase();
  return (
    id === TAMPERED_PRODUCT_ID ||
    id.includes("void") ||
    id.includes("tamper")
  );
}

// LATER: replace with a real fetch against the backend verification API.
export function getSealVerification(productId: string): VerificationPayload {
  return isVoidRequest(productId) ? TAMPERED_PAYLOAD : VALID_PAYLOAD;
}
