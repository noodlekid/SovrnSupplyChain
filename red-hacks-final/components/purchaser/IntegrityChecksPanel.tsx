"use client"

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react"

import { cn } from "@/lib/utils"
import type { IntegrityCheck } from "@/lib/purchaser/types"

type IntegrityChecksPanelProps = {
  checks: IntegrityCheck[]
}

export function IntegrityChecksPanel({ checks }: IntegrityChecksPanelProps) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
      <h2 className="font-mono text-sm uppercase tracking-[0.18em] text-brand">Integrity Checks</h2>
      <ul className="mt-4 flex flex-col gap-3">
        {checks.map((check) => (
          <li key={check.label} className="flex items-start gap-3">
            <StatusIcon status={check.status} />
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">{check.label}</p>
              <p className="text-xs leading-relaxed text-text-primary">{check.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function StatusIcon({ status }: { status: IntegrityCheck["status"] }) {
  const base = "size-4 shrink-0 mt-0.5"
  if (status === "passed") return <CheckCircle2 className={cn(base, "text-emerald-400")} />
  if (status === "warning") return <AlertTriangle className={cn(base, "text-amber-400")} />
  return <XCircle className={cn(base, "text-brand")} />
}
