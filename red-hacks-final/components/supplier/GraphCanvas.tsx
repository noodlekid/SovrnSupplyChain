"use client";
/* =========================================================================
   PROVENANCE // node canvas
   Pannable/zoomable DAG, three layouts (Flow / Tier Ledger / Provenance Tree),
   collapsible tiers (a collapsed tier folds into one summary "stack" node),
   on-canvas search, and click-to-add-input in supplier issue mode.
   ========================================================================= */
import type { PointerEvent as ReactPointerEvent, WheelEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { supplierById } from "@/lib/supplier/data";
import type {
  AttestationInput,
  AttMap,
  Ledger,
  LayoutId,
  ModeId,
  Supplier,
  Tier,
} from "@/lib/supplier/types";

import { Country, Icon, StatusDot, TIER_META, TypeChip, tierNo } from "./primitives";
import type { IconName } from "./primitives";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The node-shaped fields the canvas reads. Committed attestations and the live
 *  draft (whose numeric fields are strings mid-edit) are both assignable. */
export interface GraphAtt {
  id: string;
  supplier: string;
  product: string;
  country: string;
  qty: number | string;
  unit: string;
  tier: Tier;
  inputs: AttestationInput[];
}

interface CollapsedStack {
  id: string;
  tier: Tier;
  __collapsed: true;
  count: number;
  matchCount: number;
}
type RenderNode = GraphAtt | CollapsedStack;
interface Pos {
  x: number;
  y: number;
  w: number;
  h: number;
  tier: Tier;
}
type PosMap = Record<string, Pos>;
type Overrides = Record<LayoutId, Record<string, { x: number; y: number }>>;

const isCollapsed = (n: RenderNode): n is CollapsedStack =>
  (n as CollapsedStack).__collapsed === true;

/* renderNodes already includes draft + synthetic collapsed-tier stacks. */
function computeLayout(
  renderNodes: RenderNode[],
  layout: LayoutId,
  overrides?: Record<string, { x: number; y: number }>,
): PosMap {
  const byTier: Record<Tier, RenderNode[]> = { 0: [], 1: [], 2: [], 3: [] };
  renderNodes.forEach((a) => {
    byTier[(a.tier == null ? 1 : a.tier) as Tier].push(a);
  });
  const pos: PosMap = {};
  const sizeOf = (a: RenderNode) => {
    if (layout === "ledger") return { w: isCollapsed(a) ? 188 : 206, h: 78 };
    return { w: 196, h: isCollapsed(a) ? 84 : 96 };
  };

  if (layout === "flow") {
    const colW = 300;
    const rowH = 132;
    const padX = 70;
    const padY = 64;
    ([0, 1, 2, 3] as Tier[]).forEach((t) =>
      byTier[t].forEach((a, i) => {
        const s = sizeOf(a);
        pos[a.id] = { x: padX + t * colW, y: padY + i * rowH, w: s.w, h: s.h, tier: t };
      }),
    );
  } else if (layout === "ledger") {
    const bandH = 150;
    const colW = 230;
    const padX = 176;
    const padY = 78;
    ([0, 1, 2, 3] as Tier[]).forEach((t) =>
      byTier[t].forEach((a, i) => {
        const s = sizeOf(a);
        pos[a.id] = { x: padX + i * colW, y: padY + t * bandH, w: s.w, h: s.h, tier: t };
      }),
    );
  } else {
    // tree
    const bandH = 158;
    const colW = 230;
    const padY = 60;
    let minX = Infinity;
    ([0, 1, 2, 3] as Tier[]).forEach((t) => {
      const row = byTier[t];
      row.forEach((a, i) => {
        const s = sizeOf(a);
        const x = (i - (row.length - 1) / 2) * colW;
        pos[a.id] = { x, y: padY + t * bandH, w: s.w, h: s.h, tier: t };
        minX = Math.min(minX, x);
      });
    });
    const shift = 140 - minX;
    Object.values(pos).forEach((p) => {
      p.x += shift;
    });
  }
  if (overrides)
    Object.keys(overrides).forEach((id) => {
      if (pos[id]) {
        pos[id].x = overrides[id].x;
        pos[id].y = overrides[id].y;
      }
    });
  return pos;
}

function edgePath(s: Pos | undefined, t: Pos | undefined, layout: LayoutId): string {
  if (!s || !t) return "";
  if (layout === "flow") {
    const x1 = s.x + s.w;
    const y1 = s.y + s.h / 2;
    const x2 = t.x;
    const y2 = t.y + t.h / 2;
    const dx = Math.max(48, (x2 - x1) / 2);
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  }
  if (layout === "ledger") {
    const x1 = s.x + s.w / 2;
    const y1 = s.y + s.h;
    const x2 = t.x + t.w / 2;
    const y2 = t.y;
    const my = (y1 + y2) / 2;
    return `M${x1},${y1} L${x1},${my} L${x2},${my} L${x2},${y2}`;
  }
  const x1 = s.x + s.w / 2;
  const y1 = s.y + s.h;
  const x2 = t.x + t.w / 2;
  const y2 = t.y;
  const dy = Math.max(34, (y2 - y1) / 2);
  return `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`;
}

/* ---- collapsed-tier "stack" card ---------------------------------------- */
function CollapsedCard({
  node,
  pos,
  matchCount,
  onExpand,
}: {
  node: CollapsedStack;
  pos: Pos;
  matchCount: number;
  onExpand: (tier: Tier) => void;
}) {
  const m = TIER_META[pos.tier];
  const sheet = (inset: string, opacity: number) => ({
    position: "absolute" as const,
    inset,
    background: "var(--panel-2)",
    borderWidth: "1px",
    borderStyle: "solid" as const,
    borderColor: "var(--line-2)",
    borderLeftWidth: "3px",
    borderLeftColor: m.hue,
    borderRadius: 5,
    opacity,
  });
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onExpand(pos.tier);
      }}
      style={{
        position: "absolute",
        left: pos.x,
        top: pos.y,
        width: pos.w,
        height: pos.h,
        cursor: "pointer",
        boxSizing: "border-box",
      }}
    >
      <div style={sheet("6px -6px -6px 6px", 0.5)} />
      <div style={sheet("3px -3px -3px 3px", 0.75)} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--panel-2)",
          borderWidth: "1px",
          borderStyle: "solid",
          borderColor: "var(--line-2)",
          borderLeftWidth: "3px",
          borderLeftColor: m.hue,
          borderRadius: 5,
          padding: "8px 11px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
          <TypeChip tier={pos.tier} />
          <span
            className="mono"
            style={{ fontSize: 9, color: "var(--txt-dim)", letterSpacing: "0.06em" }}
          >
            TIER {tierNo(pos.tier)}
          </span>
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--txt-1)" }}>
          {node.count} attestation{node.count !== 1 ? "s" : ""}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
          {matchCount > 0 && (
            <span className="mono" style={{ fontSize: 9.5, color: "var(--accent)" }}>
              {matchCount} match{matchCount !== 1 ? "es" : ""}
            </span>
          )}
          <span className="mono" style={{ fontSize: 9.5, color: "var(--txt-dim)" }}>
            click to expand
          </span>
        </div>
      </div>
    </div>
  );
}

/* ---- a single attestation node card ------------------------------------- */
function NodeCard({
  att,
  pos,
  supplier,
  ledger,
  isDraft,
  isSelected,
  isFocused,
  isEligible,
  dimmed,
  isMine,
  mode,
  layout,
  onClick,
  onDragStart,
}: {
  att: GraphAtt;
  pos: Pos;
  supplier: Supplier | undefined;
  ledger: Ledger;
  isDraft: boolean;
  isSelected: boolean;
  isFocused: boolean;
  isEligible: boolean;
  dimmed: boolean;
  isMine: boolean;
  mode: ModeId;
  layout: LayoutId;
  onClick: (att: GraphAtt) => void;
  onDragStart: (e: ReactPointerEvent, id: string) => void;
}) {
  const m = TIER_META[pos.tier];
  const led = ledger[att.id];
  const compact = layout === "ledger";
  const border = isDraft || isSelected
    ? "var(--accent)"
    : isFocused
      ? "var(--txt-1)"
      : "var(--line-2)";
  return (
    <div
      onPointerDown={(e) => onDragStart(e, att.id)}
      onClick={(e) => {
        e.stopPropagation();
        onClick(att);
      }}
      style={{
        position: "absolute",
        left: pos.x,
        top: pos.y,
        width: pos.w,
        height: pos.h,
        boxSizing: "border-box",
        background: isDraft
          ? "color-mix(in oklab, var(--accent) 9%, var(--panel-2))"
          : "var(--panel-2)",
        border: `1.5px ${isDraft ? "dashed" : "solid"} ${border}`,
        borderRadius: 5,
        padding: compact ? "7px 9px 7px 11px" : "9px 11px 9px 13px",
        cursor: mode === "issue" && isEligible && !isDraft ? "copy" : "pointer",
        opacity: dimmed ? 0.26 : 1,
        boxShadow:
          isSelected || isDraft
            ? "0 0 0 3px color-mix(in oklab, var(--accent) 22%, transparent), 0 6px 20px -8px #000"
            : isFocused
              ? "0 0 0 2px color-mix(in oklab, var(--txt-1) 30%, transparent), 0 6px 22px -8px #000"
              : "0 2px 8px -4px rgba(0,0,0,0.5)",
        transition: "box-shadow .18s, border-color .18s, opacity .18s",
        userSelect: "none",
        overflow: "hidden",
      }}
    >
      {/* tier stripe: a separate absolutely-positioned div, NOT borderLeft —
          mixing border shorthand + borderLeft on one element warns/throws on
          the focus/selection re-render. */}
      {!isDraft && (
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: 3,
            background: m.hue,
          }}
        />
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: compact ? 3 : 5,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <TypeChip tier={pos.tier} />
          {isDraft && (
            <span
              className="mono"
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: "var(--accent)",
                letterSpacing: "0.06em",
              }}
            >
              DRAFT
            </span>
          )}
          {isMine && !isDraft && (
            <span
              className="mono"
              style={{
                fontSize: 8.5,
                fontWeight: 700,
                color: "var(--accent)",
                letterSpacing: "0.04em",
                border: "1px solid color-mix(in oklab, var(--accent) 45%, transparent)",
                borderRadius: 3,
                padding: "1px 4px",
              }}
            >
              MINE
            </span>
          )}
        </div>
        {isDraft ? (
          <Icon name="pen" size={12} style={{ color: "var(--accent)" }} />
        ) : (
          <StatusDot status="verified" size={6} />
        )}
      </div>
      <div
        style={{
          fontSize: compact ? 12 : 13,
          fontWeight: 600,
          color: "var(--txt-1)",
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {att.product || (
          <span style={{ color: "var(--txt-dim)", fontStyle: "italic" }}>
            Untitled output
          </span>
        )}
      </div>
      {!compact && (
        <div
          style={{
            fontSize: 10.5,
            color: "var(--txt-dim)",
            marginTop: 2,
            marginBottom: 5,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {supplier ? supplier.name : "New supplier"}
        </div>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: "auto",
          fontSize: 10.5,
        }}
      >
        <Country code={att.country} />
        <span className="mono" style={{ color: "var(--txt-2)" }}>
          {att.qty != null ? `${att.qty.toLocaleString()} ${att.unit || ""}` : "—"}
        </span>
      </div>
      {compact && supplier && (
        <div
          style={{
            fontSize: 9.5,
            color: "var(--txt-dim)",
            marginTop: 3,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {supplier.short}
        </div>
      )}
      {led && led.avail < 0 && (
        <div title="Over-consumed" style={{ position: "absolute", top: 6, right: 6 }}>
          <Icon name="warn" size={12} style={{ color: "var(--bad)" }} />
        </div>
      )}
    </div>
  );
}

/* ---- the canvas ---------------------------------------------------------- */
interface GraphCanvasProps {
  atts: GraphAtt[];
  draft: GraphAtt | null;
  mode: ModeId;
  selectedRefs: string[];
  onToggleInput: (att: GraphAtt) => void;
  onFocus: (id: string | null) => void;
  focusedId: string | null;
  layout: LayoutId;
  setLayout: (l: LayoutId) => void;
  ledger: Ledger;
  attMap: AttMap;
  collapsed: Set<Tier>;
  toggleTier: (tier: Tier) => void;
  mineId: string | null;
  query: string;
  setQuery: (q: string) => void;
}

interface Transform {
  x: number;
  y: number;
  k: number;
}

export function GraphCanvas({
  atts,
  draft,
  mode,
  selectedRefs,
  onToggleInput,
  onFocus,
  focusedId,
  layout,
  setLayout,
  ledger,
  attMap,
  collapsed,
  toggleTier,
  mineId,
  query,
  setQuery,
}: GraphCanvasProps) {
  const [t, setT] = useState<Transform>({ x: 0, y: 0, k: 0.82 });
  const [overrides, setOverrides] = useState<Overrides>({
    flow: {},
    ledger: {},
    tree: {},
  });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const vpRef = useRef<HTMLDivElement>(null);
  const pan = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const drag = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  const allReal = useMemo<GraphAtt[]>(
    () => (draft ? [...atts, draft] : atts),
    [atts, draft],
  );

  // search matching
  const q = (query || "").trim().toLowerCase();
  const matches = useCallback(
    (a: GraphAtt) => {
      if (!q) return false;
      const s = supplierById(a.supplier);
      return (
        a.product +
        " " +
        a.id +
        " " +
        (s ? s.name + " " + s.short : "") +
        " " +
        a.country
      )
        .toLowerCase()
        .includes(q);
    },
    [q],
  );

  // synthetic stack nodes for collapsed tiers (draft tier never collapses)
  const renderNodes = useMemo<RenderNode[]>(() => {
    const out: RenderNode[] = [];
    const counts: Record<Tier, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    const mcount: Record<Tier, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    allReal.forEach((a) => {
      counts[a.tier]++;
      if (matches(a)) mcount[a.tier]++;
      const tierCollapsed = collapsed.has(a.tier) && a.id !== "__draft__";
      if (!tierCollapsed) out.push(a);
    });
    ([0, 1, 2, 3] as Tier[]).forEach((tier) => {
      if (collapsed.has(tier) && counts[tier] > 0) {
        out.push({
          id: "tier:" + tier,
          tier,
          __collapsed: true,
          count: counts[tier],
          matchCount: mcount[tier],
        });
      }
    });
    return out;
  }, [allReal, collapsed, matches]);

  const positions = useMemo(
    () => computeLayout(renderNodes, layout, overrides[layout]),
    [renderNodes, layout, overrides],
  );

  const bounds = useMemo(() => {
    let maxX = 600;
    let maxY = 400;
    Object.values(positions).forEach((p) => {
      maxX = Math.max(maxX, p.x + p.w);
      maxY = Math.max(maxY, p.y + p.h);
    });
    return { w: maxX + 140, h: maxY + 120 };
  }, [positions]);

  // edges, remapped through collapsed tiers
  const mapId = useCallback(
    (id: string) => {
      const a = attMap[id] || (draft && draft.id === id ? draft : null);
      if (a && a.id !== "__draft__" && collapsed.has(a.tier)) return "tier:" + a.tier;
      return id;
    },
    [attMap, draft, collapsed],
  );

  const edges = useMemo(() => {
    const seen = new Set<string>();
    const es: { from: string; to: string; draft: boolean }[] = [];
    allReal.forEach((a) =>
      (a.inputs ?? []).forEach((inp) => {
        const from = mapId(inp.ref);
        const to = mapId(a.id);
        if (from === to) return;
        if (!positions[from] || !positions[to]) return;
        const key = from + ">" + to + (a.id === "__draft__" ? "*" : "");
        if (seen.has(key)) return;
        seen.add(key);
        es.push({ from, to, draft: a.id === "__draft__" });
      }),
    );
    return es;
  }, [allReal, positions, mapId]);

  const fit = useCallback(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const k = clamp(
      Math.min(rect.width / bounds.w, rect.height / bounds.h) * 0.92,
      0.3,
      1.1,
    );
    setT({ k, x: (rect.width - bounds.w * k) / 2, y: (rect.height - bounds.h * k) / 2 });
  }, [bounds]);

  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  function onWheel(e: WheelEvent) {
    if (!vpRef.current) return;
    const rect = vpRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    setT((prev) => {
      const k = clamp(prev.k * (1 - e.deltaY * 0.0015), 0.3, 2);
      const r = k / prev.k;
      return { k, x: mx - (mx - prev.x) * r, y: my - (my - prev.y) * r };
    });
  }
  function onPointerDownBg(e: ReactPointerEvent) {
    if (e.button !== 0) return;
    pan.current = { sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y, moved: false };
  }
  function onPointerMove(e: ReactPointerEvent) {
    if (drag.current) {
      const rdx = e.clientX - drag.current.sx;
      const rdy = e.clientY - drag.current.sy;
      if (!drag.current.moved && Math.hypot(rdx, rdy) < 4) return; // below threshold = still a click
      if (!drag.current.moved) {
        drag.current.moved = true;
        try {
          vpRef.current?.setPointerCapture(e.pointerId);
        } catch {
          /* noop */
        }
      }
      const dx = rdx / t.k;
      const dy = rdy / t.k;
      const id = drag.current.id;
      const ox = drag.current.ox;
      const oy = drag.current.oy;
      setOverrides((o) => ({
        ...o,
        [layout]: { ...o[layout], [id]: { x: ox + dx, y: oy + dy } },
      }));
    } else if (pan.current) {
      const rdx = e.clientX - pan.current.sx;
      const rdy = e.clientY - pan.current.sy;
      if (!pan.current.moved && Math.hypot(rdx, rdy) < 4) return;
      if (!pan.current.moved) {
        pan.current.moved = true;
        try {
          vpRef.current?.setPointerCapture(e.pointerId);
        } catch {
          /* noop */
        }
      }
      const ox = pan.current.ox;
      const oy = pan.current.oy;
      setT((p) => ({ ...p, x: ox + rdx, y: oy + rdy }));
    }
  }
  function onPointerUp() {
    pan.current = null;
    drag.current = null;
  }
  function startNodeDrag(e: ReactPointerEvent, id: string) {
    if (e.button !== 0) return;
    e.stopPropagation(); // block bg pan; do NOT capture yet (would eat the click)
    const cur = positions[id];
    if (!cur) return;
    drag.current = { id, sx: e.clientX, sy: e.clientY, ox: cur.x, oy: cur.y, moved: false };
  }

  const LAYOUTS: { id: LayoutId; icon: IconName; label: string }[] = [
    { id: "flow", icon: "flow", label: "Flow" },
    { id: "ledger", icon: "ledger", label: "Tiers" },
    { id: "tree", icon: "tree", label: "Tree" },
  ];

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background: "var(--canvas)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "radial-gradient(var(--canvas-dot) 1px, transparent 1px)",
          backgroundSize: `${26 * t.k}px ${26 * t.k}px`,
          backgroundPosition: `${t.x}px ${t.y}px`,
          pointerEvents: "none",
        }}
      />

      {/* ledger band guides + labels */}
      {layout === "ledger" && (
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {([0, 1, 2, 3] as Tier[]).map((tier) => {
            const y = (78 + tier * 150) * t.k + t.y;
            return (
              <div
                key={"l" + tier}
                className="mono"
                style={{
                  position: "absolute",
                  left: 18,
                  top: y,
                  fontSize: 10,
                  letterSpacing: "0.1em",
                  color: TIER_META[tier].hue,
                  fontWeight: 700,
                }}
              >
                TIER {tierNo(tier)}
                <br />
                <span style={{ color: "var(--txt-dim)", fontWeight: 400 }}>
                  {TIER_META[tier].label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div
        ref={vpRef}
        onWheel={onWheel}
        onPointerDown={onPointerDownBg}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={() => onFocus(null)}
        style={{
          position: "absolute",
          inset: 0,
          cursor: pan.current ? "grabbing" : "grab",
          touchAction: "none",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: bounds.w,
            height: bounds.h,
            transform: `translate(${t.x}px,${t.y}px) scale(${t.k})`,
            transformOrigin: "0 0",
          }}
        >
          <svg
            width={bounds.w}
            height={bounds.h}
            style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}
          >
            <defs>
              <marker id="arr" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M1,1 L6,3.5 L1,6" fill="none" stroke="var(--line-2)" strokeWidth="1.2" />
              </marker>
              <marker id="arrA" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M1,1 L6,3.5 L1,6" fill="none" stroke="var(--accent)" strokeWidth="1.4" />
              </marker>
            </defs>
            {edges.map((e, i) => {
              const hot =
                e.draft ||
                hoverId === e.from ||
                hoverId === e.to ||
                focusedId === e.from ||
                focusedId === e.to;
              return (
                <path
                  key={i}
                  d={edgePath(positions[e.from], positions[e.to], layout)}
                  fill="none"
                  stroke={e.draft ? "var(--accent)" : hot ? "var(--txt-2)" : "var(--line-2)"}
                  strokeWidth={e.draft ? 1.8 : hot ? 1.6 : 1.2}
                  strokeDasharray={e.draft ? "5 4" : "none"}
                  markerEnd={e.draft ? "url(#arrA)" : "url(#arr)"}
                  style={{ transition: "stroke .15s" }}
                />
              );
            })}
          </svg>
          {renderNodes.map((a) => {
            const pos = positions[a.id];
            if (!pos) return null;
            if (isCollapsed(a))
              return (
                <CollapsedCard
                  key={a.id}
                  node={a}
                  pos={pos}
                  matchCount={a.matchCount}
                  onExpand={toggleTier}
                />
              );
            const isDraft = a.id === "__draft__";
            const isSel = selectedRefs.includes(a.id);
            const dim = q !== "" && !isDraft && !matches(a);
            return (
              <div
                key={a.id}
                onPointerEnter={() => setHoverId(a.id)}
                onPointerLeave={() => setHoverId(null)}
              >
                <NodeCard
                  att={a}
                  pos={pos}
                  supplier={supplierById(a.supplier)}
                  ledger={ledger}
                  isDraft={isDraft}
                  isSelected={isSel}
                  isFocused={focusedId === a.id}
                  isEligible={!isDraft}
                  isMine={!!mineId && a.supplier === mineId}
                  dimmed={dim}
                  mode={mode}
                  layout={layout}
                  onDragStart={startNodeDrag}
                  onClick={(att) => {
                    if (mode === "issue" && !isDraft) onToggleInput(att);
                    else onFocus(att.id);
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* SEARCH overlay (top-left) */}
      <div style={{ position: "absolute", top: 14, left: 14, width: 250 }}>
        <div className="search-box canvas-search">
          <Icon name="search" size={13} style={{ color: "var(--txt-dim)" }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, suppliers, IDs…"
          />
          {q && (
            <button
              className="x-btn"
              style={{ width: 18, height: 18 }}
              onClick={() => setQuery("")}
            >
              <Icon name="cross" size={10} />
            </button>
          )}
        </div>
        {/* tier collapse chips */}
        <div className="tier-chips">
          <span
            className="mono"
            style={{ fontSize: 9, letterSpacing: "0.1em", color: "var(--txt-dim)" }}
          >
            TIERS
          </span>
          {([0, 1, 2, 3] as Tier[]).map((tier) => (
            <button
              key={tier}
              className="tier-chip"
              data-collapsed={collapsed.has(tier)}
              title={
                collapsed.has(tier)
                  ? `Expand Tier ${tierNo(tier)}`
                  : `Collapse Tier ${tierNo(tier)}`
              }
              onClick={() => toggleTier(tier)}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 2,
                  background: TIER_META[tier].hue,
                  opacity: collapsed.has(tier) ? 0.4 : 1,
                }}
              />
              {tierNo(tier)}
            </button>
          ))}
        </div>
      </div>

      {/* layout switcher (top-right) */}
      <div
        style={{
          position: "absolute",
          top: 14,
          right: 14,
          display: "flex",
          gap: 4,
          padding: 4,
          background: "var(--panel)",
          border: "1px solid var(--line)",
          borderRadius: 7,
          boxShadow: "0 4px 14px -6px #000",
        }}
      >
        {LAYOUTS.map((L) => (
          <button
            key={L.id}
            onClick={() => setLayout(L.id)}
            title={L.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 10px",
              borderRadius: 5,
              border: "1px solid transparent",
              cursor: "pointer",
              font: "inherit",
              fontSize: 11.5,
              background: layout === L.id ? "var(--accent-soft)" : "transparent",
              color: layout === L.id ? "var(--accent)" : "var(--txt-2)",
            }}
          >
            <Icon name={L.icon} size={14} />
            <span style={{ fontWeight: layout === L.id ? 600 : 400 }}>{L.label}</span>
          </button>
        ))}
      </div>

      {/* zoom */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          right: 16,
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <button
          onClick={() => setT((p) => ({ ...p, k: clamp(p.k * 1.18, 0.3, 2) }))}
          className="ctl-btn"
          style={{ width: 30, height: 30, fontSize: 16 }}
        >
          +
        </button>
        <button
          onClick={() => setT((p) => ({ ...p, k: clamp(p.k / 1.18, 0.3, 2) }))}
          className="ctl-btn"
          style={{ width: 30, height: 30, fontSize: 16 }}
        >
          −
        </button>
        <button
          onClick={fit}
          className="ctl-btn"
          title="Fit to view"
          style={{ width: 30, height: 30 }}
        >
          <Icon name="refresh" size={14} />
        </button>
      </div>

      {/* status line */}
      <div
        className="mono"
        style={{
          position: "absolute",
          bottom: 18,
          left: 16,
          fontSize: 10.5,
          color: "var(--txt-dim)",
          display: "flex",
          gap: 14,
        }}
      >
        <span>{Math.round(t.k * 100)}%</span>
        <span>
          {atts.length}
          {draft ? "+1" : ""} nodes · {edges.length} edges
        </span>
        {mode === "issue" && (
          <span style={{ color: "var(--accent)" }}>● click upstream nodes to add inputs</span>
        )}
        {q && mode !== "issue" && (
          <span style={{ color: "var(--accent)" }}>● filtering “{query}”</span>
        )}
      </div>
    </div>
  );
}

export default GraphCanvas;
