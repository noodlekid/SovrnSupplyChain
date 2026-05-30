/* =========================================================================
   PROVENANCE // Supplier Console — seed data
   A multi-tier Canadian drone supply chain, expressed as a DAG of
   cryptographically-signed attestations, plus the verified supplier registry.
   Tiers are stored 0-3 internally and DISPLAYED as 1-4 (Raw=Tier 1 ... Final=Tier 4).
   ========================================================================= */
import type {
  Attestation,
  AttestationType,
  Country,
  Supplier,
  Tier,
} from "./types";

export const COUNTRIES: Record<string, Country> = {
  CA: { code: "CA", name: "Canada", flag: "🇨🇦", domestic: true },
  US: { code: "US", name: "United States", flag: "🇺🇸", domestic: false },
  CN: { code: "CN", name: "China", flag: "🇨🇳", domestic: false },
  DE: { code: "DE", name: "Germany", flag: "🇩🇪", domestic: false },
  FR: { code: "FR", name: "France", flag: "🇫🇷", domestic: false },
};

// ----- Supplier registry (verified identities) ---------------------------
export const SUPPLIERS: Supplier[] = [
  { id: "SUP-0945", name: "Borealis UAV Systems", short: "BOREALIS", role: "Final Assembler", tier: 3, country: "CA", city: "Mirabel, QC", status: "verified", since: "2023-05-30", fpr: "5c:12:8a:4d:e7:36:b9:01:7f:24:60:ce:93:18:af:62", pub: "ed25519:MCowBQYDK2VwAyEA5c128a4de736b9017f2460ce9318af62" },
  { id: "SUP-0481", name: "Aurora Propulsion Systems", short: "AURORA", role: "Subassembly Integrator", tier: 2, country: "CA", city: "Mirabel, QC", status: "verified", since: "2023-04-11", fpr: "a7:f3:9c:21:0e:bb:54:8d:cc:1f:90:3a:7e:42:d6:88", pub: "ed25519:MCowBQYDK2VwAyEAa7f39c210ebb548dcc1f903a7e42d688" },
  { id: "SUP-0601", name: "Vimy Airframes", short: "VIMY", role: "Subassembly Integrator", tier: 2, country: "CA", city: "Winnipeg, MB", status: "verified", since: "2022-10-04", fpr: "8e:41:b0:27:3c:9d:15:6a:f2:08:7b:34:c1:90:5e:2d", pub: "ed25519:MCowBQYDK2VwAyEA8e41b0273c9d156af2087b34c1905e2d" },
  { id: "SUP-0192", name: "Cascade Precision Machining", short: "CASCADE", role: "Component Manufacturer", tier: 1, country: "CA", city: "Burnaby, BC", status: "verified", since: "2022-11-02", fpr: "3d:11:7a:c8:42:9f:60:1b:e5:73:aa:0c:19:8f:b4:52", pub: "ed25519:MCowBQYDK2VwAyEA3d117ac8429f601be573aa0c198fb452" },
  { id: "SUP-0337", name: "BoreaPower Cells", short: "BOREA", role: "Component Manufacturer", tier: 1, country: "CA", city: "Bécancour, QC", status: "verified", since: "2023-01-19", fpr: "9b:42:01:de:7c:33:a8:15:64:f0:2d:91:bc:08:5e:77", pub: "ed25519:MCowBQYDK2VwAyEA9b4201de7c33a81564f02d91bc085e77" },
  { id: "SUP-0258", name: "Northwind Avionics", short: "NORTHWIND", role: "Component Manufacturer", tier: 1, country: "CA", city: "Ottawa, ON", status: "verified", since: "2022-08-30", fpr: "c4:88:2f:10:9a:6d:71:e3:0b:55:fc:24:83:d9:01:ae", pub: "ed25519:MCowBQYDK2VwAyEAc4882f109a6d71e30b55fc2483d901ae" },
  { id: "SUP-0640", name: "Maritime Composites", short: "MARITIME", role: "Component Manufacturer", tier: 1, country: "CA", city: "Halifax, NS", status: "verified", since: "2022-12-12", fpr: "7a:30:6f:91:c2:48:0d:5b:e6:13:99:24:8f:a0:71:dc", pub: "ed25519:MCowBQYDK2VwAyEA7a306f91c2480d5be61399248fa071dc" },
  { id: "SUP-0418", name: "Laurentian Electronics", short: "LAURENT", role: "Component Manufacturer", tier: 1, country: "CA", city: "Trois-Rivières, QC", status: "verified", since: "2023-02-22", fpr: "2b:6c:90:e4:71:3a:88:0f:d5:19:42:ac:67:b3:0e:91", pub: "ed25519:MCowBQYDK2VwAyEA2b6c90e4713a880fd51942ac67b30e91" },
  { id: "SUP-0377", name: "Cabot Wiring", short: "CABOT", role: "Component Manufacturer", tier: 1, country: "CA", city: "St. John\u2019s, NL", status: "verified", since: "2022-07-18", fpr: "d9:04:5b:7e:21:c6:38:90:1a:6f:b2:4d:83:e0:15:7c", pub: "ed25519:MCowBQYDK2VwAyEAd9045b7e21c638901a6fb24d83e0157c" },
  { id: "SUP-0444", name: "Glacier Optics", short: "GLACIER", role: "Component Manufacturer", tier: 1, country: "CA", city: "Kelowna, BC", status: "verified", since: "2023-03-27", fpr: "f1:38:7c:02:9a:54:6d:b8:23:0e:91:4a:cf:60:2b:85", pub: "ed25519:MCowBQYDK2VwAyEAf1387c029a546db8230e914acf602b85" },
  { id: "SUP-0282", name: "Selkirk Mechanical", short: "SELKIRK", role: "Component Manufacturer", tier: 1, country: "CA", city: "Selkirk, MB", status: "verified", since: "2022-09-14", fpr: "6a:2d:11:f3:80:5c:47:9e:b1:34:08:da:71:96:e2:0f", pub: "ed25519:MCowBQYDK2VwAyEA6a2d11f3805c479eb13408da7196e20f" },
  { id: "SUP-0103", name: "Saguenay Aluminium", short: "SAGUENAY", role: "Raw Material Producer", tier: 0, country: "CA", city: "Saguenay, QC", status: "verified", since: "2021-06-14", fpr: "1f:09:bd:73:55:e1:42:8c:97:3a:0d:6b:24:af:50:e8", pub: "ed25519:MCowBQYDK2VwAyEA1f09bd7355e1428c973a0d6b24af50e8" },
  { id: "SUP-0099", name: "Ungava Lithium Works", short: "UNGAVA", role: "Raw Material Producer", tier: 0, country: "CA", city: "Kuujjuaq, QC", status: "verified", since: "2023-03-08", fpr: "6e:23:91:0a:bc:4f:88:d2:17:5e:30:99:a1:7c:f4:0b", pub: "ed25519:MCowBQYDK2VwAyEA6e23910abc4f88d2175e3099a17cf40b" },
  { id: "SUP-0150", name: "Champlain Steel", short: "CHAMPLAIN", role: "Raw Material Producer", tier: 0, country: "CA", city: "Hamilton, ON", status: "verified", since: "2021-11-23", fpr: "4c:7a:18:e0:35:9b:62:1d:88:f4:20:5a:c3:76:0e:91", pub: "ed25519:MCowBQYDK2VwAyEA4c7a18e0359b621d88f4205ac3760e91" },
  { id: "SUP-0211", name: "Yukon Rare Earths", short: "YUKON", role: "Raw Material Producer", tier: 0, country: "CA", city: "Whitehorse, YT", status: "verified", since: "2023-01-05", fpr: "a0:5e:33:c1:74:28:9f:6b:12:d7:40:8e:b5:01:6c:39", pub: "ed25519:MCowBQYDK2VwAyEAa05e33c174289f6b12d7408eb5016c39" },
  { id: "SUP-0533", name: "Prairie Polymers", short: "PRAIRIE", role: "Raw Material Producer", tier: 0, country: "CA", city: "Regina, SK", status: "verified", since: "2022-04-30", fpr: "b7:1c:46:08:e9:52:3d:7a:90:64:af:21:8c:05:d3:6e", pub: "ed25519:MCowBQYDK2VwAyEAb71c4608e9523d7a9064af218c05d36e" },
  { id: "SUP-0710", name: "Pacifica Polymer Imports", short: "PACIFICA", role: "Material Importer", tier: 0, country: "CN", city: "Shenzhen, CN", status: "verified", since: "2022-02-21", fpr: "b2:7d:44:e0:19:6c:35:af:82:11:cd:50:73:9e:08:1a", pub: "ed25519:MCowBQYDK2VwAyEAb27d44e0196c35af8211cd50739e081a" },
  { id: "SUP-0822", name: "Shenzhen MicroSemi", short: "MICROSEMI", role: "Material Importer", tier: 0, country: "CN", city: "Shenzhen, CN", status: "verified", since: "2021-09-05", fpr: "e8:55:1c:39:7b:02:64:da:90:4f:18:a3:2c:67:bd:31", pub: "ed25519:MCowBQYDK2VwAyEAe8551c397b0264da904f18a32c67bd31" },
  { id: "SUP-0902", name: "Optronics Pacific", short: "OPTRONICS", role: "Material Importer", tier: 0, country: "US", city: "Portland, US", status: "verified", since: "2022-06-11", fpr: "c3:90:27:6e:41:b8:5a:0d:f2:18:73:9c:24:e6:05:8b", pub: "ed25519:MCowBQYDK2VwAyEAc390276e41b85a0df218739c24e6058b" },
];

// ----- Seed attestations (existing chain of custody) ---------------------
// labourHours/tier are filled in by the post-processing loop below.
type SeedAttestation = Omit<Attestation, "tier" | "labourHours"> & {
  labourHours?: number;
};

const SEED: SeedAttestation[] = [
  // --- Tier 0 · raw materials / imports ---
  { id: "att:7f3a91c0", supplier: "SUP-0103", product: "Primary Aluminium Ingot", type: "raw_material", country: "CA", qty: 5000, unit: "kg", materialsCost: 8000, labourCost: 12000, subTransform: false, inputs: [], issued: "2026-02-03T09:12:00Z" },
  { id: "att:2c8e44b1", supplier: "SUP-0099", product: "Lithium Cells (bulk)", type: "raw_material", country: "CA", qty: 8000, unit: "cells", materialsCost: 11000, labourCost: 14000, subTransform: false, inputs: [], issued: "2026-02-04T14:40:00Z" },
  { id: "att:5a1e7720", supplier: "SUP-0150", product: "Aircraft-Grade Steel", type: "raw_material", country: "CA", qty: 2000, unit: "kg", materialsCost: 4000, labourCost: 6000, subTransform: false, inputs: [], issued: "2026-02-02T07:30:00Z" },
  { id: "att:9d2c6184", supplier: "SUP-0211", product: "NdFeB Magnets", type: "raw_material", country: "CA", qty: 5000, unit: "units", materialsCost: 9000, labourCost: 7000, subTransform: false, inputs: [], issued: "2026-02-05T10:05:00Z" },
  { id: "att:c70b3349", supplier: "SUP-0533", product: "ABS Resin Pellets", type: "raw_material", country: "CA", qty: 3000, unit: "kg", materialsCost: 5000, labourCost: 4000, subTransform: false, inputs: [], issued: "2026-02-01T12:00:00Z" },
  { id: "att:b1d70e92", supplier: "SUP-0710", product: "Carbon-Fibre Weave", type: "raw_material", country: "CN", qty: 1200, unit: "m²", materialsCost: 15000, labourCost: 9000, subTransform: false, inputs: [], issued: "2026-01-28T03:05:00Z" },
  { id: "att:e8551c39", supplier: "SUP-0822", product: "BLDC Motor Stators", type: "raw_material", country: "CA", qty: 600, unit: "units", materialsCost: 22000, labourCost: 18000, subTransform: false, inputs: [], issued: "2026-01-30T06:22:00Z" },
  { id: "att:f4d51a08", supplier: "SUP-0902", product: "CMOS Image Sensors", type: "raw_material", country: "US", qty: 800, unit: "units", materialsCost: 26000, labourCost: 9000, subTransform: false, inputs: [], issued: "2026-01-29T17:48:00Z" },

  // --- Tier 1 · components ---
  { id: "att:3d117ac8", supplier: "SUP-0192", product: "Machined Motor Housing", type: "component", country: "CA", qty: 600, unit: "units", materialsCost: 3000, labourCost: 26000, subTransform: true, inputs: [{ ref: "att:7f3a91c0", qty: 400, unit: "kg" }], issued: "2026-02-10T11:00:00Z" },
  { id: "att:9b4201de", supplier: "SUP-0337", product: "Battery Pack 6S", type: "component", country: "CA", qty: 400, unit: "packs", materialsCost: 4000, labourCost: 21000, subTransform: true, inputs: [{ ref: "att:2c8e44b1", qty: 4800, unit: "cells" }], issued: "2026-02-11T15:30:00Z" },
  { id: "att:c4882f10", supplier: "SUP-0258", product: "Flight Controller Board", type: "component", country: "CA", qty: 500, unit: "boards", materialsCost: 9000, labourCost: 30000, labourHours: 0, subTransform: true, inputs: [], issued: "2026-02-09T08:45:00Z" },
  { id: "att:7a306f91", supplier: "SUP-0640", product: "Parachute Canopy", type: "component", country: "CA", qty: 300, unit: "units", materialsCost: 2000, labourCost: 17000, subTransform: true, inputs: [{ ref: "att:b1d70e92", qty: 1300, unit: "m²" }], issued: "2026-02-12T10:15:00Z" },
  { id: "att:2b6c90e4", supplier: "SUP-0418", product: "ESC Power Board", type: "component", country: "CA", qty: 700, unit: "boards", materialsCost: 8000, labourCost: 22000, subTransform: true, inputs: [{ ref: "att:9d2c6184", qty: 1400, unit: "units" }], issued: "2026-02-22T09:20:00Z" },
  { id: "att:d9045b7e", supplier: "SUP-0377", product: "Wiring Harness", type: "component", country: "CA", qty: 900, unit: "units", materialsCost: 3000, labourCost: 15000, subTransform: true, inputs: [], issued: "2026-02-10T14:10:00Z" },
  { id: "att:f1387c02", supplier: "SUP-0444", product: "Gimbal Camera Module", type: "component", country: "CA", qty: 350, unit: "units", materialsCost: 4000, labourCost: 26000, subTransform: true, inputs: [{ ref: "att:f4d51a08", qty: 320, unit: "units" }, { ref: "att:c70b3349", qty: 200, unit: "kg" }], issued: "2026-02-14T11:35:00Z" },
  { id: "att:6a2d11f3", supplier: "SUP-0282", product: "Landing Gear Assembly", type: "component", country: "CA", qty: 350, unit: "units", materialsCost: 3000, labourCost: 18000, subTransform: true, inputs: [{ ref: "att:5a1e7720", qty: 1200, unit: "kg" }], issued: "2026-02-12T16:00:00Z" },

  // --- Tier 2 · subassemblies ---
  { id: "att:a7f39c21", supplier: "SUP-0481", product: "Propulsion Module", type: "subassembly", country: "CA", qty: 350, unit: "modules", materialsCost: 2000, labourCost: 28000, subTransform: true, inputs: [{ ref: "att:3d117ac8", qty: 400, unit: "units" }, { ref: "att:e8551c39", qty: 400, unit: "units" }, { ref: "att:9b4201de", qty: 350, unit: "packs" }], issued: "2026-02-18T13:20:00Z" },
  { id: "att:8e41b027", supplier: "SUP-0601", product: "Avionics & Frame Bay", type: "subassembly", country: "CA", qty: 320, unit: "bays", materialsCost: 3000, labourCost: 30000, subTransform: true, inputs: [{ ref: "att:c4882f10", qty: 300, unit: "boards" }, { ref: "att:2b6c90e4", qty: 300, unit: "boards" }, { ref: "att:d9045b7e", qty: 300, unit: "units" }, { ref: "att:f1387c02", qty: 300, unit: "units" }], issued: "2026-02-20T10:40:00Z" },

  // --- Tier 3 · finished good ---
  { id: "att:5c128a4d", supplier: "SUP-0945", product: "Sentinel VTOL UAV", type: "finished", country: "CA", qty: 300, unit: "units", materialsCost: 5000, labourCost: 40000, subTransform: true, inputs: [{ ref: "att:a7f39c21", qty: 300, unit: "modules" }, { ref: "att:8e41b027", qty: 300, unit: "bays" }, { ref: "att:7a306f91", qty: 240, unit: "units" }, { ref: "att:6a2d11f3", qty: 300, unit: "units" }], issued: "2026-02-25T16:50:00Z" },
];

const tierForType = (type: AttestationType): Tier =>
  type === "raw_material" ? 0 : type === "component" ? 1 : type === "subassembly" ? 2 : 3;

export const ATTESTATIONS: Attestation[] = SEED.map((a) => {
  const sup = SUPPLIERS.find((s) => s.id === a.supplier);
  return {
    ...a,
    signed: true,
    signerFpr: sup?.fpr,
    contentHash:
      "sha256:" +
      a.id.slice(4).padEnd(8, "0") +
      "d41d8cd98f00b204e9800998ecf8427e".slice(0, 56),
    signature: null,
    // ≈ CAD $55/hr, deterministic — only when not already set.
    labourHours: a.labourHours == null ? Math.round(a.labourCost / 55) : a.labourHours,
    tier: tierForType(a.type),
  };
});

export const TYPE_LABEL: Record<AttestationType, string> = {
  raw_material: "Raw Material",
  component: "Component",
  subassembly: "Subassembly",
  finished: "Finished Good",
};

export const supplierById = (id: string): Supplier | undefined =>
  SUPPLIERS.find((s) => s.id === id);

export const attById = (
  id: string,
  list: Attestation[] = ATTESTATIONS,
): Attestation | undefined => list.find((a) => a.id === id);

export const PROV = {
  COUNTRIES,
  SUPPLIERS,
  ATTESTATIONS,
  TYPE_LABEL,
  supplierById,
  attById,
};
