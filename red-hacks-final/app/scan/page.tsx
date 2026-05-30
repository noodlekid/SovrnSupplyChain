import type { Metadata } from "next";

import { SupplierScanExperience } from "@/components/scan/SupplierScanExperience";

export const metadata: Metadata = {
  title: "Scan a Product · SOVRN",
  description:
    "Scan a product seal to trace its signed supply chain and verify country-of-origin provenance.",
};

export default function ScanPage() {
  return <SupplierScanExperience />;
}
