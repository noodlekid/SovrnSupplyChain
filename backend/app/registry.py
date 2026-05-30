"""Supplier-key + anchor registries, loaded once from backend/data/registry/.

- supplier_public_keys.json : { "version", "keys": { supplier_id: base64_pubkey } }
- anchor_registry.json      : { "version", "authority_public_key", "anchors":
                                [ {attestation_id, content_hash, product_id} ], "signature" }
  Trusted as shipped (it's the kit's ground truth). Absence from anchors is NOT a violation.
"""

from __future__ import annotations

import json
from pathlib import Path

_DATA = Path(__file__).resolve().parent.parent / "data" / "registry"


class Registry:
    def __init__(self, supplier_keys: dict[str, str], anchors: list[dict], authority_pubkey: str | None):
        self._keys = supplier_keys
        self._anchor_by_id = {a["attestation_id"]: a for a in anchors if "attestation_id" in a}
        self.authority_pubkey = authority_pubkey

    def supplier_pubkey(self, supplier_id: str | None) -> str | None:
        return self._keys.get(supplier_id) if supplier_id is not None else None

    def has_supplier(self, supplier_id: str | None) -> bool:
        return supplier_id in self._keys

    def anchor(self, attestation_id: str | None) -> dict | None:
        return self._anchor_by_id.get(attestation_id) if attestation_id is not None else None


def _load(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def load_registry(data_dir: Path = _DATA) -> Registry:
    keys_doc = _load(data_dir / "supplier_public_keys.json")
    anchors_doc = _load(data_dir / "anchor_registry.json")
    return Registry(
        supplier_keys=keys_doc.get("keys", {}),
        anchors=anchors_doc.get("anchors", []),
        authority_pubkey=anchors_doc.get("authority_public_key"),
    )


# Loaded once at import; swap the files (not the code) to change registries.
default_registry = load_registry()
