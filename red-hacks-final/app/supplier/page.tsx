import type { Metadata } from "next";
import { Suspense } from "react";

import { SupplierConsole } from "@/components/supplier/SupplierConsole";
import "@/components/supplier/supplier-console.css";

export const metadata: Metadata = {
  title: "Supplier Console · PROVENANCE",
  description:
    "Issue and audit cryptographically-signed supply-chain attestations: traverse the chain-of-custody DAG, verify integrity, and compute Canadian content.",
};

export default function SupplierPage() {
  return (
    <Suspense fallback={null}>
      <SupplierConsole />
    </Suspense>
  );
}
