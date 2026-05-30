"""Event-day swap zone.

Every artifact handed out at kickoff implements one of the interfaces here:
``Canonicalizer``, ``Signer``/``Verifier``, ``IdentityRegistry``, the wire adapter,
and (later) the substantial-transformation predicate. The pipeline, DAG, cost math,
and findings depend ONLY on these interfaces — never on a concrete wire format — so
kickoff is adapter implementation, not architecture.
"""
