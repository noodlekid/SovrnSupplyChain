// Schema-faithful types for the cryptographic provenance verification flow.
// These mirror the two real backend payloads exactly:
//   1. The purchaser summary (verdict + content % + chain validity + anomalies).
//   2. The supplier attestation chain (one signed object per supply-chain step).
//
// The UI consumes a derived view model (see compute-seal.ts); these are the raw
// shapes that the hardcoded demo data and the future backend API both produce.

// ---------------------------------------------------------------------------
// Purchaser summary
// ---------------------------------------------------------------------------

export type Designation =
  | "product_of_canada"
  | "made_in_canada"
  | "does_not_qualify"
  | "cannot_certify";

export type AnomalySeverity = "critical" | "warning";

export type Anomaly = {
  // The attestation this anomaly was raised against, when applicable.
  attestation_id?: string;
  supplier_id?: string;
  // Free-form category, e.g. "integrity" | "quantity" | "registry" | "signature".
  type: string;
  severity: AnomalySeverity;
  title: string;
  detail: string;
};

export type PurchaserSummary = {
  product_attestation_id: string;
  canadian_content_percentage: number;
  designation: Designation;
  chain_valid: boolean;
  anomalies: Anomaly[];
};

// ---------------------------------------------------------------------------
// Supplier attestation chain
// ---------------------------------------------------------------------------

export type AttestationOutput = {
  name: string;
  quantity_produced: number;
  unit: string;
};

export type AttestationCosts = {
  material_cad: number;
  labour_hours: number;
  labour_cost_cad: number;
};

export type AttestationSignature = {
  algorithm: string;
  value: string;
};

export type SupplierAttestation = {
  attestation_id: string;
  version: string;
  supplier_id: string;
  timestamp: string;
  action_type: string;
  // ISO 3166-1 alpha-2 country code, e.g. "CA", "FR", "US".
  performed_in_country: string;
  // attestation_ids of the inputs this step consumed.
  parents: string[];
  output: AttestationOutput;
  costs: AttestationCosts;
  signature: AttestationSignature;
};

// The combined payload the verification page receives for a product. The future
// backend API will return exactly this shape.
export type VerificationPayload = {
  summary: PurchaserSummary;
  attestations: SupplierAttestation[];
};
