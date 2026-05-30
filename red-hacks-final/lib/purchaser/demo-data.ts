import type { VerificationResult } from "./types"

// HARDCODED DEMO DATA — replace with backend verification response later.
// Backend will provide supplier locations, signature status, registry status,
// cost breakdown, Canadian content percentage, and designation.
//
// The lat/lng coordinates below are hardcoded supplier origins. They will later
// be replaced by verified supplier locations returned from the attestation chain.
export const DEMO_VERIFICATION: VerificationResult = {
  productId: "drone-001",
  productName: "Sentinel-CX4 Autonomous Surveillance Drone",
  signatureStatus: "valid",
  supplierRegistryStatus: "valid",
  chainStatus: "valid",
  designation: "Made in Canada",
  canadianContentPercent: 78,
  totalMaterialCost: 20100,
  totalLabourCost: 8200,
  canadianMaterialCost: 11600,
  canadianLabourCost: 6100,
  foreignMaterialCost: 8500,
  foreignLabourCost: 2100,
  finalAssembly: {
    name: "Final Assembly & Integration",
    supplierName: "SkyGuard Systems",
    city: "Waterloo, ON",
    country: "Canada",
    lat: 43.4643,
    lng: -80.5204,
  },
  parts: [
    {
      id: "part-airframe",
      partName: "Carbon-Fiber Airframe",
      supplierName: "AeroComposites Inc.",
      city: "Montreal, QC",
      country: "Canada",
      lat: 45.5019,
      lng: -73.5674,
      materialCost: 4200,
      labourCost: 1800,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-fcb",
      partName: "Flight Controller Board",
      supplierName: "NorthStar Electronics",
      city: "Kanata, ON",
      country: "Canada",
      lat: 45.3001,
      lng: -75.8957,
      materialCost: 2600,
      labourCost: 1500,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-battery",
      partName: "Lithium Battery Pack",
      supplierName: "CellCore Energy",
      city: "Mississauga, ON",
      country: "Canada",
      lat: 43.589,
      lng: -79.6441,
      materialCost: 1800,
      labourCost: 700,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-motors",
      partName: "Brushless Drive Motors",
      supplierName: "TaiyoDrive K.K.",
      city: "Nagoya",
      country: "Japan",
      lat: 35.1815,
      lng: 136.9066,
      materialCost: 3100,
      labourCost: 900,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-camera",
      partName: "Optical Camera Module",
      supplierName: "VisionOptik GmbH",
      city: "Stuttgart",
      country: "Germany",
      lat: 48.7758,
      lng: 9.1829,
      materialCost: 5400,
      labourCost: 1200,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-gnss",
      partName: "GPS / GNSS Module",
      supplierName: "Maple Navigation",
      city: "Calgary, AB",
      country: "Canada",
      lat: 51.0447,
      lng: -114.0719,
      materialCost: 1500,
      labourCost: 600,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-props",
      partName: "Composite Propellers",
      supplierName: "WestCoast Composites",
      city: "Vancouver, BC",
      country: "Canada",
      lat: 49.2827,
      lng: -123.1207,
      materialCost: 600,
      labourCost: 400,
      signatureValid: true,
      registryVerified: true,
    },
    {
      id: "part-harness",
      partName: "Wiring Harness",
      supplierName: "Atlantic Assemblies",
      city: "Halifax, NS",
      country: "Canada",
      lat: 44.6488,
      lng: -63.5752,
      materialCost: 900,
      labourCost: 1100,
      signatureValid: true,
      registryVerified: true,
    },
  ],
  integrityChecks: [
    {
      label: "Cryptographic Signature",
      status: "passed",
      description: "Ed25519 attestation signature verified against the manufacturer public key.",
    },
    {
      label: "Supplier Registry",
      status: "passed",
      description: "All supplier identities matched against the verified Canadian supplier registry.",
    },
    {
      label: "Attestation Chain",
      status: "passed",
      description: "Component attestations form an unbroken chain to final assembly.",
    },
    {
      label: "Tamper Evidence",
      status: "passed",
      description: "No tampering detected in the signed bill of materials.",
    },
    {
      label: "Timestamp Anchoring",
      status: "warning",
      description: "One sub-component attestation was anchored 4 hours after manufacture.",
    },
  ],
  provenanceChain: [
    {
      id: "prov-1",
      title: "Component Attestations Issued",
      actor: "8 verified suppliers",
      location: "Canada · Japan · Germany",
      timestamp: "2026-04-12 09:14 UTC",
      hash: "0x4f9a…c21b",
    },
    {
      id: "prov-2",
      title: "Sub-Assembly Attestation",
      actor: "SkyGuard Systems",
      location: "Waterloo, ON",
      timestamp: "2026-04-18 16:02 UTC",
      hash: "0x9d33…7ea0",
    },
    {
      id: "prov-3",
      title: "Final Assembly Signed",
      actor: "SkyGuard Systems",
      location: "Waterloo, ON",
      timestamp: "2026-04-19 11:47 UTC",
      hash: "0x1c70…b95f",
    },
    {
      id: "prov-4",
      title: "Provenance Record Anchored",
      actor: "Canadian Provenance Registry",
      location: "Ottawa, ON",
      timestamp: "2026-04-19 12:05 UTC",
      hash: "0xa845…0f12",
    },
  ],
}

// Helper used by the route. Currently returns hardcoded demo data regardless of
// the requested productId.
//
// LATER: replace this with a real fetch against the backend verification API, e.g.
//   const res = await fetch(`/api/verify/${productId}`)
//   return (await res.json()) as VerificationResult
export function getVerificationResult(productId: string): VerificationResult {
  // HARDCODED DEMO DATA — replace with backend verification response later.
  return { ...DEMO_VERIFICATION, productId }
}
