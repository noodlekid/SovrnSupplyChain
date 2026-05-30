/* =========================================================================
   PROVENANCE // Supplier Console — shared types
   ========================================================================= */

export type Tier = 0 | 1 | 2 | 3;
export type AttestationType =
  | "raw_material"
  | "component"
  | "subassembly"
  | "finished";
export type ActionType =
  | "raw_material_supply"
  | "manufacturing"
  | "sub_assembly"
  | "final_assembly";
export type CheckStatus = "pass" | "warn" | "fail";
export type Severity = "critical" | "warning";
export type LayoutId = "flow" | "ledger" | "tree";
export type ViewId = "auditor" | "supplier";
export type ModeId = "browse" | "issue";
export type Designation =
  | "Product of Canada"
  | "Made in Canada"
  | "Does not qualify";

export interface Country {
  code: string;
  name: string;
  flag: string;
  domestic: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  short: string;
  role: string;
  tier: Tier;
  country: string;
  city: string;
  status: "verified" | "revoked";
  since: string;
  fpr: string;
  pub: string;
}

export interface AttestationInput {
  ref: string;
  qty: number;
  unit: string;
}

export interface Attestation {
  id: string;
  supplier: string;
  product: string;
  type: AttestationType;
  country: string;
  qty: number;
  unit: string;
  materialsCost: number;
  labourCost: number;
  labourHours?: number;
  subTransform: boolean;
  inputs: AttestationInput[];
  issued: string;
  tier: Tier;
  signed?: boolean;
  signerFpr?: string;
  contentHash?: string;
  signature?: string | null;
  /** Auditor-only override used by the tamper-evidence check. */
  __tamperOk?: boolean;
}

/** A work-in-progress attestation in the issue flow. Numeric fields are kept as
 *  strings while editing and coerced via numericDraft() before hashing/checks. */
export interface Draft {
  id: "__draft__";
  supplier: string;
  product: string;
  type: AttestationType;
  tier: Tier;
  country: string;
  qty: number | string;
  unit: string;
  materialsCost: number | string;
  labourCost: number | string;
  labourHours: number | string;
  subTransform: boolean;
  inputs: AttestationInput[];
  issued: string;
  signature: string | null;
  signed: boolean;
  contentHash?: string;
  signerFpr?: string;
}

/** A draft coerced to numbers — assignable to the Attestation-like shape the
 *  engine consumes. */
export interface NumericDraft {
  id: string;
  supplier: string;
  product: string;
  type: AttestationType;
  tier: Tier;
  country: string;
  qty: number;
  unit: string;
  materialsCost: number;
  labourCost: number;
  labourHours: number;
  subTransform: boolean;
  inputs: AttestationInput[];
  issued: string;
  signature: string | null;
  signed: boolean;
  contentHash?: string;
  signerFpr?: string;
  __tamperOk?: boolean;
}

export interface PayloadParent {
  attestation_id: string;
  quantity_consumed: number;
  unit: string;
}

export interface Payload {
  version: string;
  action_type: string;
  supplier_id: string;
  performed_in_country: string;
  timestamp: string;
  parents: PayloadParent[];
  output: { name: string; quantity_produced: number; unit: string };
  costs: { material_cad: number; labour_hours: number; labour_cost_cad: number };
  substantial_transformation: boolean;
}

export interface Check {
  key: "sig" | "qty" | "struct" | "tamper" | "location" | "temporal" | "labour";
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface Finding {
  attId: string;
  product: string;
  supplier: Supplier | undefined;
  country: string;
  category: Check["key"];
  label: string;
  severity: Severity;
  detail: string;
}

export interface Rollup {
  nodes: AttestationLike[];
  byCountry: Record<string, number>;
  total: number;
  caTotal: number;
  caPct: number;
  designation: Designation;
  tier: "product" | "made" | "none";
  lastTransform: string | null;
  lastInCanada: boolean;
  cycle: boolean;
  missing: string[];
}

export interface LedgerEntry {
  produced: number;
  unit: string;
  consumed: number;
  avail: number;
}

export type Ledger = Record<string, LedgerEntry>;

/** The engine accepts both committed attestations and the numeric draft. */
export type AttestationLike = Attestation | NumericDraft;

export type AttMap = Record<string, AttestationLike>;

export interface LogLine {
  t: string;
  lvl: "sys" | "info" | "ok" | "warn" | "bad";
  msg: string;
}
