"""Build REAL signed demo chains for the red-hacks-final frontend.

Re-signs the frontend's parafoil chain with real Ed25519 keys so it verifies cleanly against our
backend: ~58.4% Canadian content, made_in_canada, no anomalies. Also emits a tampered variant (a
cost altered AFTER signing → real signature_invalid + downstream parent_hash_mismatch).

Outputs:
  red-hacks-final/lib/chains/parafoil.valid.json      {product_attestation_id, attestations}
  red-hacks-final/lib/chains/parafoil.tampered.json
  + appends demo suppliers' public keys to backend/data/registry/supplier_public_keys.json (additive)

Supplier keys derive from a fixed seed (keypair_from_seed), so re-runs are stable and no private keys
need storing. Registry additions are additive (never overwrite) → the 97.8% training score is unchanged.

Run: uv run --directory backend python -m scripts.build_demo_chains
"""

from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path

from reference_lib import content_hash, keypair_from_seed, sign_attestation

ROOT = Path(__file__).resolve().parents[2]
REGISTRY = ROOT / "backend" / "data" / "registry" / "supplier_public_keys.json"
CHAINS_DIR = ROOT / "red-hacks-final" / "lib" / "chains"
PRODUCT_ID = "att-anchor-0012"

# Parafoil topology (from the frontend's seal-demo-data), adapted to verify clean:
#  - action_type uses the backend enum (component_manufacture / subassembly / final_integration);
#  - raw-material labour is folded into material_cad (raws keep 0 labour hours — the model's
#    raw_material_supply max is 0.0 — which avoids a spurious labour outlier; node cost + country are
#    unchanged so the % is identical);
#  - timestamps are standard (MM in {00,30}, SS=00) to avoid timing-outlier flags;
#  - parent quantity_consumed <= parent quantity_produced (mass-balance safe).
NODES = [
    {"id": "att-anchor-0001", "supplier": "sup-porcher", "country": "FR",
     "action": "raw_material_supply", "ts": "2026-03-06T09:00:00Z",
     "output": {"name": "PN9 Ripstop Fabric", "quantity_produced": 8.0, "unit": "m2"},
     "costs": {"material_cad": 360.0, "labour_hours": 0.0, "labour_cost_cad": 0.0}, "parents": []},
    {"id": "att-anchor-0002", "supplier": "sup-falltech", "country": "US",
     "action": "raw_material_supply", "ts": "2026-03-07T11:00:00Z",
     "output": {"name": "Steel Cutaway Hardware Set", "quantity_produced": 1.0, "unit": "set"},
     "costs": {"material_cad": 400.0, "labour_hours": 0.0, "labour_cost_cad": 0.0}, "parents": []},
    {"id": "att-anchor-0003", "supplier": "sup-yangtze", "country": "CN",
     "action": "raw_material_supply", "ts": "2026-03-08T03:00:00Z",
     "output": {"name": "Nylon Webbing Spool", "quantity_produced": 50.0, "unit": "m"},
     "costs": {"material_cad": 110.0, "labour_hours": 0.0, "labour_cost_cad": 0.0}, "parents": []},
    {"id": "att-anchor-0004", "supplier": "sup-maplethread", "country": "CA",
     "action": "raw_material_supply", "ts": "2026-03-09T14:00:00Z",
     "output": {"name": "Bonded Nylon Thread", "quantity_produced": 2000.0, "unit": "m"},
     "costs": {"material_cad": 180.0, "labour_hours": 0.0, "labour_cost_cad": 0.0}, "parents": []},
    {"id": "att-anchor-0005", "supplier": "sup-laurentian-lines", "country": "CA",
     "action": "component_manufacture", "ts": "2026-03-12T10:00:00Z",
     "output": {"name": "Suspension Line Set", "quantity_produced": 1.0, "unit": "set"},
     "costs": {"material_cad": 120.0, "labour_hours": 4.0, "labour_cost_cad": 120.0},
     "parents": [{"ref": "att-anchor-0004", "qty": 1000.0}]},
    {"id": "att-anchor-0006", "supplier": "sup-borealis-canopy", "country": "CA",
     "action": "component_manufacture", "ts": "2026-03-15T16:00:00Z",
     "output": {"name": "Cut & Sewn Canopy", "quantity_produced": 1.0, "unit": "ea"},
     "costs": {"material_cad": 100.0, "labour_hours": 7.0, "labour_cost_cad": 220.0},
     "parents": [{"ref": "att-anchor-0001", "qty": 6.0}, {"ref": "att-anchor-0004", "qty": 500.0}]},
    {"id": "att-anchor-0007", "supplier": "sup-prairie-rigging", "country": "CA",
     "action": "subassembly", "ts": "2026-03-17T13:00:00Z",
     "output": {"name": "Canopy & Line Subassembly", "quantity_produced": 1.0, "unit": "ea"},
     "costs": {"material_cad": 40.0, "labour_hours": 8.0, "labour_cost_cad": 160.0},
     "parents": [{"ref": "att-anchor-0005", "qty": 1.0}, {"ref": "att-anchor-0006", "qty": 1.0}]},
    {"id": PRODUCT_ID, "supplier": "sup-northwind-rigging", "country": "CA",
     "action": "final_integration", "ts": "2026-03-18T09:00:00Z",
     "output": {"name": "Tactical Parafoil Recovery System", "quantity_produced": 1.0, "unit": "ea"},
     "costs": {"material_cad": 82.0, "labour_hours": 6.0, "labour_cost_cad": 200.0},
     "parents": [{"ref": "att-anchor-0002", "qty": 1.0}, {"ref": "att-anchor-0003", "qty": 30.0},
                 {"ref": "att-anchor-0007", "qty": 1.0}]},
]


def _seeded_keypair(supplier_id: str) -> tuple[str, str]:
    seed = hashlib.sha256(f"provenance-demo:{supplier_id}".encode()).digest()  # 32 bytes
    return keypair_from_seed(seed)


def build() -> tuple[list[dict], dict[str, str]]:
    existing = json.loads(REGISTRY.read_text(encoding="utf-8"))["keys"]
    new_keys: dict[str, str] = {}
    sid_map: dict[str, str] = {}  # original supplier -> registry id (never overwrite an existing key)
    for node in NODES:
        sid = node["supplier"]
        reg_id = sid if sid not in existing else f"{sid}-demo"
        sid_map[sid] = reg_id
        if reg_id not in new_keys:
            new_keys[reg_id] = _seeded_keypair(reg_id)[1]

    chash: dict[str, str] = {}
    out_unit: dict[str, str] = {}
    chain: list[dict] = []
    for node in NODES:  # topological order (parents precede children)
        reg_id = sid_map[node["supplier"]]
        att = {
            "attestation_id": node["id"],
            "version": "1.0",
            "supplier_id": reg_id,
            "timestamp": node["ts"],
            "action_type": node["action"],
            "performed_in_country": node["country"],
            "parents": [
                {"attestation_id": p["ref"], "content_hash": chash[p["ref"]],
                 "quantity_consumed": p["qty"], "unit": out_unit[p["ref"]]}
                for p in node["parents"]
            ],
            "output": node["output"],
            "costs": node["costs"],
        }
        priv = _seeded_keypair(reg_id)[0]
        signed = sign_attestation(att, priv)
        chash[node["id"]] = content_hash(signed)
        out_unit[node["id"]] = node["output"]["unit"]
        chain.append(signed)
    return chain, new_keys


def main() -> None:
    chain, new_keys = build()

    # Merge demo keys into the registry (additive — never overwrite existing keys).
    reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
    added = {k: v for k, v in new_keys.items() if k not in reg["keys"]}
    reg["keys"].update(added)
    REGISTRY.write_text(json.dumps(reg, indent=2) + "\n", encoding="utf-8")

    CHAINS_DIR.mkdir(parents=True, exist_ok=True)
    valid = {"product_attestation_id": PRODUCT_ID, "attestations": chain}
    (CHAINS_DIR / "parafoil.valid.json").write_text(json.dumps(valid, indent=2) + "\n", encoding="utf-8")

    # Tampered: alter a cost AFTER signing → signature_invalid on that node + parent_hash_mismatch on its child.
    tampered_chain = copy.deepcopy(chain)
    for att in tampered_chain:
        if att["attestation_id"] == "att-anchor-0006":
            att["costs"]["labour_cost_cad"] = 90.0  # was 220 — "modified after signing"
    tampered = {"product_attestation_id": PRODUCT_ID, "attestations": tampered_chain}
    (CHAINS_DIR / "parafoil.tampered.json").write_text(json.dumps(tampered, indent=2) + "\n", encoding="utf-8")

    print(f"added {len(added)} demo supplier keys: {sorted(added)}")
    print(f"wrote {CHAINS_DIR / 'parafoil.valid.json'} + parafoil.tampered.json")

    # Self-verify in-process (registry already written, so default_registry loads the fresh file).
    from app.verify import verify_chain
    for name, payload in (("valid", valid), ("tampered", tampered)):
        r = verify_chain(payload["product_attestation_id"], payload["attestations"])
        anoms = [(a.type, a.attestation_id) for a in r.anomalies]
        print(f"[{name:9}] pct={r.canadian_content_percentage}  designation={r.designation.value}  "
              f"chain_valid={r.chain_valid}  anomalies={anoms}")


if __name__ == "__main__":
    main()
