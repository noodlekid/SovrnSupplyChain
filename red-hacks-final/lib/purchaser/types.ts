// Shared TypeScript types for the purchaser verification experience.
// These mirror the eventual backend verification response contract.

export type VerificationStatus = "pending" | "valid" | "invalid"

export type SupplierPart = {
  id: string
  partName: string
  supplierName: string
  city: string
  country: string
  lat: number
  lng: number
  materialCost: number
  labourCost: number
  signatureValid: boolean
  registryVerified: boolean
}

export type IntegrityCheck = {
  label: string
  status: "passed" | "failed" | "warning"
  description: string
}

export type ProvenanceEntry = {
  id: string
  title: string
  actor: string
  location: string
  timestamp: string
  hash: string
}

export type FinalAssembly = {
  name: string
  supplierName: string
  city: string
  country: string
  lat: number
  lng: number
}

export type VerificationResult = {
  productId: string
  productName: string
  signatureStatus: VerificationStatus
  supplierRegistryStatus: VerificationStatus
  chainStatus: VerificationStatus
  designation: "Product of Canada" | "Made in Canada" | "Not eligible" | "Cannot verify"
  canadianContentPercent: number
  totalMaterialCost: number
  totalLabourCost: number
  canadianMaterialCost: number
  canadianLabourCost: number
  foreignMaterialCost: number
  foreignLabourCost: number
  finalAssembly: FinalAssembly
  parts: SupplierPart[]
  integrityChecks: IntegrityCheck[]
  // Additional provenance graph used by the ProvenanceChainPanel.
  provenanceChain: ProvenanceEntry[]
}

// A single step in the animated frontend verification workflow.
export type WorkflowStepKind =
  | "fetch"
  | "signature"
  | "registry"
  | "chain"
  | "reconstruct"
  | "map"
  | "supplier"
  | "cost"
  | "designation"
  | "zoom"

export type WorkflowStepStatus = "pending" | "active" | "done"

export type WorkflowStep = {
  id: string
  label: string
  kind: WorkflowStepKind
  status: WorkflowStepStatus
}
