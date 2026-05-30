// Server-side adapter: turns a productId into a real backend verification.
//
// Loads the matching signed chain (built by backend/scripts/build_demo_chains.py), POSTs it to the
// stateless backend /verify, and maps the lean VerifyResponse into the VerificationPayload the UI
// consumes. Runs only on the server (called from the verify page server component and the API route),
// so it calls the backend container-to-container — no CORS, and the chain's real Ed25519 signatures
// are verified for real. Falls back to the hardcoded demo payload if the backend is unreachable.

import { mapAnomaly, mapDesignation } from "@/lib/anomaly-map";
import validChain from "@/lib/chains/parafoil.valid.json";
import tamperedChain from "@/lib/chains/parafoil.tampered.json";
import type {
  Anomaly,
  SupplierAttestation,
  VerificationPayload,
} from "./attestation-schema";
import {
  TAMPERED_PRODUCT_ID,
  getSealVerification,
} from "./seal-demo-data";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

type BackendParent = {
  attestation_id: string;
  content_hash: string;
  quantity_consumed: number;
  unit: string;
};
type BackendAttestation = Omit<SupplierAttestation, "parents"> & { parents: BackendParent[] };
type BackendChain = { product_attestation_id: string; attestations: BackendAttestation[] };
type BackendResponse = {
  product_attestation_id: string;
  canadian_content_percentage: number;
  designation: "product_of_canada" | "made_in_canada" | "none";
  chain_valid: boolean;
  anomalies: { type: string; attestation_id?: string | null; details?: string | null }[];
};

function isVoid(productId: string): boolean {
  const id = productId.toLowerCase();
  return id === TAMPERED_PRODUCT_ID || id.includes("void") || id.includes("tamper");
}

export async function verifyProduct(productId: string): Promise<VerificationPayload> {
  const chain = (isVoid(productId) ? tamperedChain : validChain) as unknown as BackendChain;
  try {
    const res = await fetch(`${BACKEND_URL}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        product_attestation_id: chain.product_attestation_id,
        attestations: chain.attestations,
      }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`backend /verify ${res.status}`);
    const v = (await res.json()) as BackendResponse;

    const supplierOf = new Map(chain.attestations.map((a) => [a.attestation_id, a.supplier_id]));
    const attestations: SupplierAttestation[] = chain.attestations.map((a) => ({
      attestation_id: a.attestation_id,
      version: a.version,
      supplier_id: a.supplier_id,
      timestamp: a.timestamp,
      action_type: a.action_type,
      performed_in_country: a.performed_in_country,
      parents: a.parents.map((p) => p.attestation_id), // UI wants parent ids only
      output: a.output,
      costs: a.costs,
      signature: a.signature,
    }));
    const anomalies: Anomaly[] = v.anomalies.map((an) =>
      mapAnomaly(an, supplierOf.get(an.attestation_id ?? "")),
    );

    return {
      summary: {
        product_attestation_id: v.product_attestation_id,
        canadian_content_percentage: v.canadian_content_percentage,
        designation: mapDesignation(v.designation, v.chain_valid),
        chain_valid: v.chain_valid,
        anomalies,
      },
      attestations,
    };
  } catch {
    // Backend down → keep the demo alive with the hardcoded payload.
    return getSealVerification(productId);
  }
}
