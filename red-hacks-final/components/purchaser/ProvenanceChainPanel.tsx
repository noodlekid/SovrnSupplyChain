"use client"

import type { ProvenanceEntry } from "@/lib/purchaser/types"

type ProvenanceChainPanelProps = {
  chain: ProvenanceEntry[]
}

export function ProvenanceChainPanel({ chain }: ProvenanceChainPanelProps) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
      <h2 className="font-mono text-sm uppercase tracking-[0.18em] text-brand">Provenance Chain</h2>
      <ol className="mt-4">
        {chain.map((entry, i) => {
          const isLast = i === chain.length - 1
          return (
            <li key={entry.id} className="relative flex gap-4 pb-5 last:pb-0">
              {!isLast && <span className="absolute left-[7px] top-4 h-full w-px bg-white/10" aria-hidden />}
              <span className="mt-1 size-3.5 shrink-0 rounded-full border-2 border-brand bg-black" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium text-white">{entry.title}</p>
                  <span className="shrink-0 font-mono text-[11px] tracking-[0.18em] text-text-primary">{entry.hash}</span>
                </div>
                <p className="text-xs text-text-secondary/85">
                  {entry.actor} · {entry.location}
                </p>
                <p className="mt-0.5 text-[11px] text-text-primary">{entry.timestamp}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
