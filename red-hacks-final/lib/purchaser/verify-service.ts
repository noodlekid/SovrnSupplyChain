// Server-side adapter for the verify page (server component) and the same-origin
// /api/verify route.
//
// DEMO MODE: returns the curated front-end demo payload (see seal-demo-data.ts)
// directly, so the verification UI always renders the intended drone scenario —
// regardless of whether the backend container is running.
//
// The previous implementation POSTed the signed chain to the backend /verify and
// only fell back to this payload when the backend was unreachable. To restore that
// behaviour, reinstate the fetch + mapping and use getSealVerification() as the
// catch-branch fallback again.

import type { VerificationPayload } from "./attestation-schema";
import { getSealVerification } from "./seal-demo-data";

export function verifyProduct(productId: string): Promise<VerificationPayload> {
  return Promise.resolve(getSealVerification(productId));
}
