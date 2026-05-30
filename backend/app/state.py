"""Process-wide singletons: identity registry, attestation store, risk plugins.

Seeded with the clean demo chain so a freshly started backend is immediately
demoable (GET the demo product and see a real verification report).
"""

from __future__ import annotations

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from app.adapters import wire
from app.adapters.registry import InMemoryIdentityRegistry
from app.adapters.signing import generate_keypair, keyid_for, public_key_to_str
from app.adapters.store import InMemoryAttestationStore
from app.config import Settings, make_plugin
from app.schemas import AttestationContent, Identity, Role, SignedEnvelope

settings = Settings()
registry = InMemoryIdentityRegistry()
store = InMemoryAttestationStore()
threat_plugin = make_plugin(settings.threat_model_url, "threat_model", settings.plugin_timeout)
price_plugin = make_plugin(settings.price_model_url, "price_model", settings.plugin_timeout)

demo_root: str | None = None


def seed_demo() -> None:
    """Load the clean fixture chain into the live registry + store."""
    global demo_root
    from app.fixtures import clean

    sc = clean()
    for ident in sc.registry.all():
        registry.add(ident)
    for att in sc.attestations:
        store.put(att)
    demo_root = sc.root


if settings.seed_demo:
    seed_demo()


# --------------------------------------------------------------------------- #
# Server-side signing fallback (dev custody — the documented weaker path).     #
# Default is client-side signing; this exists so the supplier UI is unblocked. #
# --------------------------------------------------------------------------- #
_dev_keys: dict[str, Ed25519PrivateKey] = {}


def server_sign(content: AttestationContent) -> SignedEnvelope:
    """Sign on the supplier's behalf with a server-held dev key (creating one if needed).

    Refuses if the supplier already exists in the registry with a key we don't hold —
    those must sign client-side (we never fabricate a key for an existing identity).
    """
    sid = content.supplier_id
    if registry.get(sid) is not None and sid not in _dev_keys:
        raise PermissionError(f"server does not hold a key for '{sid}'; sign client-side")
    if sid not in _dev_keys:
        priv, pub = generate_keypair()
        _dev_keys[sid] = priv
        registry.add(
            Identity(
                id=sid, role=Role.SUPPLIER, display_name=sid,
                jurisdiction=content.country or "CA",
                keyid=keyid_for(pub), public_key=public_key_to_str(pub),
                vouched_by="gov:ca-isb",
            )
        )
    priv = _dev_keys[sid]
    return wire.sign_content(content, keyid_for(priv.public_key()), priv)

