"use client"

import { BadgeCheck, MapPin, ShieldCheck, XCircle } from "lucide-react"

import { cn } from "@/lib/utils"
import type { SupplierPart } from "@/lib/purchaser/types"

type ActivePartCardProps = {
  part: SupplierPart | null
  index: number
  total: number
}

export function ActivePartCard({ part, index, total }: ActivePartCardProps) {
  if (!part) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-md">
        <p className="text-sm text-text-primary">Awaiting supplier mapping…</p>
      </div>
    )
  }

  const isCanadian = part.country === "Canada"

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-md">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand">
          Mapping supplier {index} / {total}
        </span>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium",
            isCanadian
              ? "border-brand/40 bg-brand/10 text-brand"
              : "border-white/15 bg-white/5 text-text-secondary",
          )}
        >
          {part.country}
        </span>
      </div>

      <h3 className="mt-2 text-lg font-semibold leading-tight text-white text-balance">{part.partName}</h3>
      <p className="text-sm text-text-secondary/85">{part.supplierName}</p>

      <div className="mt-2 flex items-center gap-1.5 text-xs text-text-primary">
        <MapPin className="size-3.5 text-brand" />
        <span>
          {part.city}, {part.country}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-1.5">
        <StatusRow ok={part.signatureValid} label="Signature" icon={<ShieldCheck className="size-3.5" />} />
        <StatusRow ok={part.registryVerified} label="Registry identity" icon={<BadgeCheck className="size-3.5" />} />
      </div>
    </div>
  )
}

function StatusRow({ ok, label, icon }: { ok: boolean; label: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-md bg-black/20 px-2.5 py-1.5">
      <span className="flex items-center gap-2 text-xs text-text-secondary/85">
        {icon}
        {label}
      </span>
      {ok ? (
        <span className="flex items-center gap-1 text-xs font-medium text-emerald-400">
          <BadgeCheck className="size-3.5" /> Verified
        </span>
      ) : (
        <span className="flex items-center gap-1 text-xs font-medium text-brand">
          <XCircle className="size-3.5" /> Failed
        </span>
      )}
    </div>
  )
}
