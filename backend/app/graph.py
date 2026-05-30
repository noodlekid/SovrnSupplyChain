"""The in-memory provenance DAG.

Nodes are attestations keyed by content hash; a directed edge ``consumer -> consumed``
points toward raw materials. References that resolve to no supplied attestation become
PHANTOM nodes so traversal and anomaly logic always have something to attach a finding
to (never a null-deref crash).

Cycle detection / post-order use DFS following ``consumer -> consumed`` out-edges, so
post-order yields leaves first, roots last — exactly the order cost accumulation wants.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from app.model import Attestation
from app.schemas import ConsumedRef, Finding, NodeStatus


@dataclass
class GraphNode:
    hash: str
    attestation: Attestation | None  # None => phantom (referenced but not supplied)
    status: NodeStatus = NodeStatus.UNVERIFIABLE
    findings: list[Finding] = field(default_factory=list)

    @property
    def is_phantom(self) -> bool:
        return self.attestation is None


@dataclass
class Edge:
    consumer: str
    consumed: str
    ref: ConsumedRef
    findings: list[Finding] = field(default_factory=list)

    @property
    def id(self) -> str:
        return f"{self.consumer[:14]}->{self.consumed[:14]}"


class ProvenanceGraph:
    def __init__(self) -> None:
        self.nodes: dict[str, GraphNode] = {}
        self.edges: list[Edge] = []
        self.out_edges: dict[str, list[Edge]] = {}  # consumer -> edges (toward leaves)
        self.in_edges: dict[str, list[Edge]] = {}   # consumed -> edges (toward roots)
        self.missing_refs: list[str] = []
        self.global_findings: list[Finding] = []

    # -- construction ----------------------------------------------------- #
    def _ensure(self, h: str, att: Attestation | None) -> GraphNode:
        node = self.nodes.get(h)
        if node is None:
            node = GraphNode(hash=h, attestation=att,
                             status=NodeStatus.UNVERIFIABLE if att else NodeStatus.PHANTOM)
            self.nodes[h] = node
            self.out_edges.setdefault(h, [])
            self.in_edges.setdefault(h, [])
        elif node.attestation is None and att is not None:  # phantom later supplied
            node.attestation = att
            node.status = NodeStatus.UNVERIFIABLE
        return node

    def roots(self) -> list[str]:
        """Finished products: real nodes consumed by no one."""
        return [h for h, n in self.nodes.items() if not n.is_phantom and not self.in_edges.get(h)]

    # -- traversal -------------------------------------------------------- #
    def reachable_from(self, root: str) -> set[str]:
        seen: set[str] = set()
        stack = [root]
        while stack:
            h = stack.pop()
            if h in seen or h not in self.nodes:
                continue
            seen.add(h)
            stack.extend(e.consumed for e in self.out_edges.get(h, []))
        return seen

    def post_order(self, root: str) -> tuple[list[str], list[list[str]]]:
        """DFS post-order from ``root`` (leaves first) + any cycles found (as node paths).

        Cycles are broken (the back-edge is skipped) so the order is always usable.
        """
        WHITE, GRAY, BLACK = 0, 1, 2
        color: dict[str, int] = {}
        order: list[str] = []
        cycles: list[list[str]] = []

        def dfs(h: str, path: list[str]) -> None:
            color[h] = GRAY
            path.append(h)
            for e in self.out_edges.get(h, []):
                nxt = e.consumed
                c = color.get(nxt, WHITE)
                if c == WHITE:
                    dfs(nxt, path)
                elif c == GRAY:  # back-edge => cycle
                    if nxt in path:
                        cycles.append(path[path.index(nxt):] + [nxt])
            path.pop()
            color[h] = BLACK
            order.append(h)

        if root in self.nodes:
            dfs(root, [])
        return order, cycles


def build_graph(attestations: list[Attestation]) -> ProvenanceGraph:
    g = ProvenanceGraph()
    for att in attestations:
        g._ensure(att.content_hash, att)
    for att in attestations:
        for ref in att.consumes:
            consumed = g.nodes.get(ref.ref)
            if consumed is None:
                g._ensure(ref.ref, None)  # phantom
                if ref.ref not in g.missing_refs:
                    g.missing_refs.append(ref.ref)
            edge = Edge(consumer=att.content_hash, consumed=ref.ref, ref=ref)
            g.edges.append(edge)
            g.out_edges[att.content_hash].append(edge)
            g.in_edges.setdefault(ref.ref, []).append(edge)
    return g
