// BFF verify endpoint. Lets client components fetch a real, backend-verified VerificationPayload
// same-origin (no CORS). The verify page (a server component) calls verifyProduct directly.

import { NextResponse } from "next/server";

import { verifyProduct } from "@/lib/purchaser/verify-service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ productId: string }> },
) {
  const { productId } = await params;
  const payload = await verifyProduct(productId);
  return NextResponse.json(payload);
}
