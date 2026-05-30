"use client";

import { useMemo, useState } from "react";
import { Check, ChevronRight, Search, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  countryName,
  formatCad,
  type ChainNode,
  type ChainTier,
} from "@/lib/purchaser/compute-seal";

interface SupplyChainPanelProps {
  tiers: ChainTier[];
}

type TierFilter = "all" | "flagged" | "foreign";

const INITIAL_LIMIT = 50;

function isFlagged(node: ChainNode): boolean {
  return Boolean(node.anomaly) || !node.signatureValid;
}

export function SupplyChainPanel({ tiers }: SupplyChainPanelProps): React.ReactElement {
  // Row-detail open state is shared across tiers so re-filtering keeps it.
  const [openRowIds, setOpenRowIds] = useState<Set<string>>(() => {
    const flagged = tiers
      .flatMap((tier) => tier.nodes)
      .filter(isFlagged)
      .map((node) => node.attestation.attestation_id);
    return new Set(flagged);
  });

  const toggleRow = (id: string): void => {
    setOpenRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {tiers.map((tier) => (
        <TierGroup
          key={tier.tier}
          tier={tier}
          openRowIds={openRowIds}
          onToggleRow={toggleRow}
        />
      ))}
    </div>
  );
}

interface TierGroupProps {
  tier: ChainTier;
  openRowIds: Set<string>;
  onToggleRow: (id: string) => void;
}

function TierGroup({ tier, openRowIds, onToggleRow }: TierGroupProps): React.ReactElement {
  const flaggedNodes = useMemo(() => tier.nodes.filter(isFlagged), [tier.nodes]);
  const hasFlags = flaggedNodes.length > 0;

  // Tiers with issues start expanded so anomalies are immediately visible.
  const [open, setOpen] = useState<boolean>(hasFlags);
  const [filter, setFilter] = useState<TierFilter>("all");
  const [query, setQuery] = useState<string>("");
  const [limit, setLimit] = useState<number>(INITIAL_LIMIT);

  const canadianCount = tier.nodes.filter(
    (n) => n.attestation.performed_in_country === "CA",
  ).length;
  const tierTotal = tier.nodes.reduce((sum, n) => sum + n.cost, 0);

  const filtered = useMemo(() => {
    let list = tier.nodes;
    if (filter === "flagged") list = list.filter(isFlagged);
    if (filter === "foreign") {
      list = list.filter((n) => n.attestation.performed_in_country !== "CA");
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((n) => {
        const haystack = [
          n.attestation.supplier_id,
          n.attestation.output.name,
          n.attestation.action_type,
          countryName(n.attestation.performed_in_country),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }
    return list;
  }, [tier.nodes, filter, query]);

  const visible = filtered.slice(0, limit);

  const filterOptions: { id: TierFilter; label: string }[] = [
    { id: "all", label: "All" },
    {
      id: "flagged",
      label: flaggedNodes.length ? `Flagged · ${flaggedNodes.length}` : "Flagged",
    },
    { id: "foreign", label: "Non-Canadian" },
  ];

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-white/[0.02] transition-colors",
        hasFlags ? "border-brand/40" : "border-white/10",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-white/[0.03]"
      >
        <ChevronRight
          className={cn(
            "size-4 flex-none text-text-primary transition-transform duration-200",
            open && "rotate-90",
          )}
        />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">
            Tier {tier.tier} · {tier.name}
          </span>
          <span className="block font-mono text-[11.5px] text-text-primary">
            {tier.nodes.length} supplier{tier.nodes.length === 1 ? "" : "s"} · {canadianCount} Canadian
          </span>
        </span>
        <span className="flex flex-none items-center gap-3">
          {hasFlags ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-1 font-mono text-[10.5px] text-brand">
              <TriangleAlert className="size-3" />
              {flaggedNodes.length} flagged
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/5 px-2.5 py-1 font-mono text-[10.5px] text-emerald-400">
              <Check className="size-3" />
              clear
            </span>
          )}
          <span className="font-mono text-[13px] text-text-secondary/85">
            {formatCad(tierTotal)}
          </span>
        </span>
      </button>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t border-white/10 p-3">
            <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {filterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={cn(
                      "rounded-full border px-3 py-1 font-mono text-[11px] tracking-[0.02em] transition-colors",
                      filter === opt.id
                        ? "border-white/30 bg-white/10 text-white"
                        : "border-white/12 bg-transparent text-text-primary hover:text-text-secondary",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <label className="relative flex items-center sm:w-56">
                <Search className="pointer-events-none absolute left-3 size-3.5 text-text-primary" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search suppliers…"
                  className="w-full rounded-full border border-white/12 bg-white/[0.03] py-1.5 pl-8 pr-3 font-mono text-[12px] text-text-secondary placeholder:text-text-primary/70 focus:border-white/30 focus:outline-none"
                />
              </label>
            </div>

            {visible.length === 0 ? (
              <p className="px-1 py-4 text-center font-mono text-[12px] text-text-primary">
                No suppliers match this filter.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {visible.map((node) => (
                  <ChainRow
                    key={node.attestation.attestation_id}
                    node={node}
                    open={openRowIds.has(node.attestation.attestation_id)}
                    onToggle={() => onToggleRow(node.attestation.attestation_id)}
                  />
                ))}
              </div>
            )}

            {filtered.length > limit && (
              <button
                type="button"
                onClick={() => setLimit((l) => l + INITIAL_LIMIT)}
                className="mt-2 w-full rounded-lg border border-white/12 py-2 font-mono text-[11.5px] text-text-primary transition-colors hover:bg-white/[0.03]"
              >
                Show {Math.min(INITIAL_LIMIT, filtered.length - limit)} more of {filtered.length}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ChainRowProps {
  node: ChainNode;
  open: boolean;
  onToggle: () => void;
}

function ChainRow({ node, open, onToggle }: ChainRowProps): React.ReactElement {
  const { attestation, signatureValid, anomaly } = node;
  const flagged = Boolean(anomaly) || !signatureValid;
  const isCanadian = attestation.performed_in_country === "CA";

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-white/[0.03] transition-colors",
        flagged ? "border-brand/40" : "border-white/10",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="grid w-full grid-cols-[auto_1fr_auto_auto] items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03]"
      >
        <span
          className={cn(
            "size-2.5 flex-none rounded-full",
            flagged ? "bg-brand shadow-glow" : "bg-emerald-400",
          )}
        />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-white">
            {attestation.output.name}
          </span>
          <span className="block truncate text-[12px] text-text-primary">
            {attestation.supplier_id} · {attestation.action_type.replaceAll("_", " ")}
          </span>
        </span>
        <span
          className={cn(
            "hidden flex-none rounded border px-2 py-0.5 font-mono text-[10.5px] sm:inline-block",
            isCanadian
              ? "border-brand/40 text-brand"
              : "border-white/15 text-text-secondary/70",
          )}
        >
          {attestation.performed_in_country}
        </span>
        <span className="flex flex-none items-center gap-2">
          <span className="font-mono text-[13px] text-text-secondary/85">
            {formatCad(node.cost)}
          </span>
          <ChevronRight
            className={cn(
              "size-4 text-text-primary transition-transform duration-200",
              open && "rotate-90",
            )}
          />
        </span>
      </button>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-4 pl-9 sm:grid-cols-3">
            <Detail label="Attestation ID" value={attestation.attestation_id} mono />
            <Detail
              label="Signature"
              value={signatureValid ? "Valid · Ed25519" : "Failed · hash mismatch"}
              tone={signatureValid ? "ok" : "bad"}
            />
            <Detail label="Origin" value={countryName(attestation.performed_in_country)} />
            <Detail
              label="Materials"
              value={formatCad(attestation.costs.material_cad)}
              mono
            />
            <Detail
              label="Labour"
              value={`${formatCad(attestation.costs.labour_cost_cad)} · ${attestation.costs.labour_hours}h`}
              mono
            />
            <Detail
              label="Output"
              value={`${attestation.output.quantity_produced} ${attestation.output.unit}`}
              mono
            />
            <Detail
              label="Consumed inputs"
              value={attestation.parents.length ? attestation.parents.join(", ") : "None (raw input)"}
              mono
              wide
            />

            {anomaly && (
              <div className="col-span-full rounded-lg border border-brand/40 bg-brand/[0.06] px-3.5 py-3">
                <p className="text-[12.5px] font-semibold text-brand">{anomaly.title}</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-text-secondary/70">
                  {anomaly.detail}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface DetailProps {
  label: string;
  value: string;
  mono?: boolean;
  wide?: boolean;
  tone?: "ok" | "bad";
}

function Detail({ label, value, mono, wide, tone }: DetailProps): React.ReactElement {
  return (
    <div className={cn(wide && "col-span-full")}>
      <p className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-primary">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-[12.5px] text-text-secondary/85",
          mono && "font-mono",
          tone === "ok" && "text-emerald-400",
          tone === "bad" && "text-brand",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export default SupplyChainPanel;
