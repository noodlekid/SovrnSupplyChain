"use client"

import { useEffect, useState } from "react"
import { ShieldCheck } from "lucide-react"

import type { VerificationResult } from "@/lib/purchaser/types"

type DesignationCardProps = {
  result: VerificationResult
  // When true the percentage counts up for a polished reveal.
  animate?: boolean
}

export function DesignationCard({ result, animate = true }: DesignationCardProps) {
  const target = result.canadianContentPercent
  const [displayed, setDisplayed] = useState(animate ? 0 : target)

  useEffect(() => {
    if (!animate) {
      setDisplayed(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 1200
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplayed(Math.round(eased * target))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [animate, target])

  return (
    <section className="grid gap-4 sm:grid-cols-2">
      {/* Canadian Content card with large percentage */}
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
        <p className="font-mono text-sm uppercase tracking-[0.18em] text-brand">Canadian Content</p>
        <div className="mt-3 flex items-end gap-1">
          <span className="font-mono text-6xl font-semibold leading-none text-white tabular-nums">{displayed}</span>
          <span className="mb-1 text-2xl font-medium text-brand">%</span>
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/40">
          <div
            className="h-full rounded-full bg-brand shadow-glow transition-[width] duration-700 ease-out"
            style={{ width: `${displayed}%` }}
          />
        </div>
        <p className="mt-3 text-xs text-text-primary">
          Verified direct material and labour content originating in Canada.
        </p>
      </div>

      {/* Designation card */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-brand/30 bg-brand/[0.06] p-5 backdrop-blur-md">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.18em] text-brand">Designation</p>
          <div className="mt-3 flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl border border-brand/40 bg-brand/15">
              <ShieldCheck className="size-6 text-brand" />
            </span>
            <span className="text-3xl font-semibold leading-tight text-white text-balance">{result.designation}</span>
          </div>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-text-secondary/85">
          Cryptographically verified against the attestation chain and Canadian supplier registry.
        </p>
      </div>
    </section>
  )
}
