"""Provenance DAG over raw attestation dicts (keyed by attestation_id).

Order of `attestations` is unspecified; we build the DAG from `parents` references.
Edges point child -> parent (toward raw materials). All structural facts the checks
and computation need (duplicates, dangling refs, cycles, hop-distance from the product)
are computed here, defensively (never raises on malformed input).
"""

from __future__ import annotations

from collections import deque
from typing import Any


class Chain:
    def __init__(self, product_attestation_id: str, attestations: list[dict[str, Any]]):
        self.product_id = product_attestation_id
        self.attestations = attestations
        self.by_id: dict[str, dict] = {}
        self.duplicate_ids: set[str] = set()
        for a in attestations:
            aid = a.get("attestation_id")
            if aid is None:
                continue
            if aid in self.by_id:
                self.duplicate_ids.add(aid)  # keep first occurrence; flag the dup
            else:
                self.by_id[aid] = a

    # -- accessors --------------------------------------------------------- #
    def get(self, aid: str | None) -> dict | None:
        return self.by_id.get(aid) if aid is not None else None

    @staticmethod
    def parent_refs(att: dict) -> list[dict]:
        refs = att.get("parents")
        return refs if isinstance(refs, list) else []

    def present_ids(self) -> set[str]:
        return set(self.by_id)

    # -- structure --------------------------------------------------------- #
    def dangling_links(self) -> list[tuple[str, str]]:
        """(child_id, missing_parent_id) for parent refs not present in the submission."""
        out: list[tuple[str, str]] = []
        present = self.present_ids()
        for aid, att in self.by_id.items():
            for p in self.parent_refs(att):
                pid = p.get("attestation_id")
                if pid is not None and pid not in present:
                    out.append((aid, pid))
        return out

    def find_cycle_nodes(self) -> set[str]:
        """Set of attestation_ids that participate in a cycle (DFS over present nodes)."""
        WHITE, GRAY, BLACK = 0, 1, 2
        color = {aid: WHITE for aid in self.by_id}
        in_cycle: set[str] = set()
        stack_path: list[str] = []

        def dfs(u: str) -> None:
            color[u] = GRAY
            stack_path.append(u)
            for p in self.parent_refs(self.by_id[u]):
                v = p.get("attestation_id")
                if v not in self.by_id:
                    continue
                if color[v] == WHITE:
                    dfs(v)
                elif color[v] == GRAY and v in stack_path:
                    # back-edge: everything from v..u is on the cycle
                    in_cycle.update(stack_path[stack_path.index(v):])
            stack_path.pop()
            color[u] = BLACK

        for aid in self.by_id:
            if color[aid] == WHITE:
                dfs(aid)
        return in_cycle

    def hop_distance_from_product(self) -> dict[str, int]:
        """BFS distance (in parent-hops) from the product to each reachable node."""
        dist: dict[str, int] = {}
        if self.product_id not in self.by_id:
            return dist
        dist[self.product_id] = 0
        q = deque([self.product_id])
        while q:
            u = q.popleft()
            for p in self.parent_refs(self.by_id[u]):
                v = p.get("attestation_id")
                if v in self.by_id and v not in dist:
                    dist[v] = dist[u] + 1
                    q.append(v)
        return dist
