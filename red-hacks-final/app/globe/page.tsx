import type { Metadata } from "next"

import { PurchaserVerificationExperience } from "@/components/purchaser/PurchaserVerificationExperience"
import { getVerificationResult } from "@/lib/purchaser/demo-data"

export const metadata: Metadata = {
  title: "Globe Demo · SOVRN",
  description: "Standalone globe-based provenance verification demo.",
}

export default function GlobeDemoPage() {
  // Standalone hardcoded demo — separate from the Seal scan/verify flow.
  const result = getVerificationResult("drone-001")
  return <PurchaserVerificationExperience result={result} />
}
