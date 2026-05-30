import type { Metadata } from "next"

import { SealVerificationExperience } from "@/components/purchaser/seal/SealVerificationExperience"
import { verifyProduct } from "@/lib/purchaser/verify-service"

export const metadata: Metadata = {
  title: "Provenance Verification · SOVRN",
  description: "Cryptographic provenance verification for Canadian supply chains.",
}

// In Next.js 16 route params are async and must be awaited.
export default async function VerifyPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params

  // Verified live by the backend (server-to-server). verify-service loads the signed chain,
  // POSTs it to /verify, and maps the result into the VerificationPayload this UI consumes.
  const payload = await verifyProduct(productId)

  return <SealVerificationExperience payload={payload} />
}
