"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CheckCircle2, Loader2, RotateCcw, ShieldCheck, SkipForward } from "lucide-react"

import { cn } from "@/lib/utils"
import type { VerificationResult, VerificationStatus, WorkflowStep, WorkflowStepKind } from "@/lib/purchaser/types"

import { SupplierGlobe, type GlobeFocusMode } from "./SupplierGlobe"
import { VerificationTimeline } from "./VerificationTimeline"
import { ActivePartCard } from "./ActivePartCard"
import { IntegrityChecksPanel } from "./IntegrityChecksPanel"
import { DesignationCard } from "./DesignationCard"
import { ProvenanceChainPanel } from "./ProvenanceChainPanel"

type Props = {
  result: VerificationResult
}

// Ordered workflow steps shown in the timeline.
const STEP_DEFS: { id: string; label: string; kind: WorkflowStepKind }[] = [
  { id: "fetch", label: "Fetching product attestation…", kind: "fetch" },
  { id: "signature", label: "Verifying cryptographic signature…", kind: "signature" },
  { id: "registry", label: "Checking verified supplier registry…", kind: "registry" },
  { id: "chain", label: "Validating attestation chain…", kind: "chain" },
  { id: "reconstruct", label: "Reconstructing drone supply chain…", kind: "reconstruct" },
  { id: "map", label: "Mapping supplier origins…", kind: "map" },
  { id: "designation", label: "Determining Canadian content designation…", kind: "designation" },
]

function buildInitialSteps(): WorkflowStep[] {
  return STEP_DEFS.map((s) => ({ ...s, status: "pending" as const }))
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function PurchaserVerificationExperience({ result }: Props) {
  const [steps, setSteps] = useState<WorkflowStep[]>(buildInitialSteps)
  const [signatureStatus, setSignatureStatus] = useState<VerificationStatus>("pending")
  const [registryStatus, setRegistryStatus] = useState<VerificationStatus>("pending")
  const [chainStatus, setChainStatus] = useState<VerificationStatus>("pending")

  const [revealedPartIds, setRevealedPartIds] = useState<string[]>([])
  const [activePartId, setActivePartId] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [showFinalAssembly, setShowFinalAssembly] = useState(false)
  const [focusMode, setFocusMode] = useState<GlobeFocusMode>("whole")
  const [showResults, setShowResults] = useState(false)

  const runIdRef = useRef(0)
  const resultsRef = useRef<HTMLDivElement>(null)
  // Holds the pending resolver for the part the camera is currently flying to.
  const settleResolverRef = useRef<{ id: string; resolve: () => void } | null>(null)

  // Resolves when the globe reports the camera has settled on `partId`, or after
  // `timeoutMs` as a safety fallback so the workflow can never stall.
  const waitForSettle = useCallback(
    (partId: string, timeoutMs: number) =>
      new Promise<void>((resolve) => {
        let done = false
        const finish = () => {
          if (done) return
          done = true
          if (settleResolverRef.current?.id === partId) settleResolverRef.current = null
          resolve()
        }
        settleResolverRef.current = { id: partId, resolve: finish }
        setTimeout(finish, timeoutMs)
      }),
    [],
  )

  const handleFocusSettled = useCallback((partId: string) => {
    if (settleResolverRef.current?.id === partId) {
      settleResolverRef.current.resolve()
    }
  }, [])

  const setStepStatus = useCallback((kind: WorkflowStepKind, status: WorkflowStep["status"]) => {
    setSteps((prev) => prev.map((s) => (s.kind === kind ? { ...s, status } : s)))
  }, [])

  const resetState = useCallback(() => {
    setSteps(buildInitialSteps())
    setSignatureStatus("pending")
    setRegistryStatus("pending")
    setChainStatus("pending")
    setRevealedPartIds([])
    setActivePartId(null)
    setActiveIndex(0)
    setShowFinalAssembly(false)
    setFocusMode("whole")
    setShowResults(false)
  }, [])

  const runWorkflow = useCallback(async () => {
    const token = ++runIdRef.current
    const alive = () => token === runIdRef.current
    resetState()
    await sleep(700)
    if (!alive()) return

    // 1. Fetch attestation.
    setStepStatus("fetch", "active")
    await sleep(900)
    if (!alive()) return
    setStepStatus("fetch", "done")

    // 2. Verify signature — must pass before any supplier locations are trusted.
    setStepStatus("signature", "active")
    await sleep(1200)
    if (!alive()) return
    setSignatureStatus("valid")
    setStepStatus("signature", "done")

    // 3. Supplier registry.
    setStepStatus("registry", "active")
    await sleep(1000)
    if (!alive()) return
    setRegistryStatus("valid")
    setStepStatus("registry", "done")

    // 4. Attestation chain.
    setStepStatus("chain", "active")
    await sleep(1000)
    if (!alive()) return
    setChainStatus("valid")
    setStepStatus("chain", "done")

    // 5. Reconstruct supply chain — reveal the final assembly hub.
    setStepStatus("reconstruct", "active")
    setShowFinalAssembly(true)
    setFocusMode("assembly")
    await sleep(1500)
    if (!alive()) return
    setStepStatus("reconstruct", "done")

    // 6. Map supplier origins one-by-one.
    setStepStatus("map", "active")
    setFocusMode("part")
    for (let i = 0; i < result.parts.length; i++) {
      const part = result.parts[i]
      setActivePartId(part.id)
      setActiveIndex(i + 1)
      // Fly to the supplier location first — wait until the globe reports the
      // camera has actually settled (with a safety timeout) before revealing.
      await waitForSettle(part.id, 1600)
      if (!alive()) return
      // …then reveal its glowing marker and draw the arc to final assembly.
      setRevealedPartIds((prev) => (prev.includes(part.id) ? prev : [...prev, part.id]))
      await sleep(900)
      if (!alive()) return
    }
    setActivePartId(null)
    setStepStatus("map", "done")

    // 7. Zoom back out to the whole globe.
    setFocusMode("whole")
    await sleep(1300)
    if (!alive()) return

    // 8. Designation.
    setStepStatus("designation", "active")
    await sleep(1000)
    if (!alive()) return
    setStepStatus("designation", "done")

    setShowResults(true)
  }, [resetState, setStepStatus, result.parts, waitForSettle])

  const skipToResults = useCallback(() => {
    runIdRef.current++ // cancel any running workflow
    setSteps(STEP_DEFS.map((s) => ({ ...s, status: "done" as const })))
    setSignatureStatus("valid")
    setRegistryStatus("valid")
    setChainStatus("valid")
    setRevealedPartIds(result.parts.map((p) => p.id))
    setActivePartId(null)
    setActiveIndex(result.parts.length)
    setShowFinalAssembly(true)
    setFocusMode("whole")
    setShowResults(true)
  }, [result.parts])

  // Auto-run the demo on mount.
  useEffect(() => {
    void runWorkflow()
    return () => {
      runIdRef.current++ // stop on unmount
    }
  }, [runWorkflow])

  // Scroll to the dashboard when it appears.
  useEffect(() => {
    if (showResults) {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [showResults])

  const activePart = result.parts.find((p) => p.id === activePartId) ?? null

  return (
    <main className="min-h-screen bg-black text-text-secondary">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/80 px-5 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-lg border border-brand/40 bg-brand/10">
            <ShieldCheck className="size-4 text-brand" />
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight text-white">{result.productName}</p>
            <p className="font-mono text-[11px] tracking-[0.18em] text-text-primary">PRODUCT ID · {result.productId}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="mr-1 hidden items-center gap-1.5 sm:flex">
            <StatusChip label="Signature" status={signatureStatus} />
            <StatusChip label="Registry" status={registryStatus} />
            <StatusChip label="Chain" status={chainStatus} />
          </div>
          <button
            onClick={() => void runWorkflow()}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-white/10"
          >
            <RotateCcw className="size-3.5" />
            Restart Demo
          </button>
          <button
            onClick={skipToResults}
            className="flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/15 px-3 py-1.5 text-xs font-medium text-brand transition-all hover:bg-brand/20 hover:shadow-glow"
          >
            <SkipForward className="size-3.5" />
            Skip to Results
          </button>
        </div>
      </header>

      {/* Hero: timeline + globe */}
      <section className="grid gap-4 p-4 lg:grid-cols-[minmax(320px,360px)_1fr]">
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-md">
            <h2 className="mb-3 font-mono text-sm uppercase tracking-[0.18em] text-brand">Verification Sequence</h2>
            <VerificationTimeline steps={steps} />
          </div>
          <ActivePartCard part={activePart} index={activeIndex} total={result.parts.length} />
        </div>

        <div className="relative flex min-h-[60vh] items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.06),transparent_60%)]">
          <SupplierGlobe
            className="w-full max-w-2xl"
            parts={result.parts}
            finalAssembly={result.finalAssembly}
            revealedPartIds={revealedPartIds}
            activePartId={activePartId}
            showFinalAssembly={showFinalAssembly}
            focusMode={focusMode}
            onFocusSettled={handleFocusSettled}
          />
          <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-4 text-[11px] text-text-primary">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-brand shadow-glow" /> Supplier origin
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rotate-45 bg-white" /> Final assembly
            </span>
          </div>
        </div>
      </section>

      {/* Results dashboard */}
      {showResults && (
        <section
          ref={resultsRef}
          className="flex flex-col gap-4 p-4 pt-2 duration-700 animate-in fade-in slide-in-from-bottom-4"
        >
          <DesignationCard result={result} animate />
          <IntegrityChecksPanel checks={result.integrityChecks} />
          <ProvenanceChainPanel chain={result.provenanceChain} />
        </section>
      )}
    </main>
  )
}

function StatusChip({ label, status }: { label: string; status: VerificationStatus }) {
  return (
    <span
      className={cn(
        "flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
        status === "valid" && "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
        status === "pending" && "border-white/15 bg-white/5 text-text-primary",
        status === "invalid" && "border-brand/40 bg-brand/10 text-brand",
      )}
    >
      {status === "valid" ? (
        <CheckCircle2 className="size-3" />
      ) : status === "pending" ? (
        <Loader2 className="size-3 animate-spin" />
      ) : null}
      {label}
    </span>
  )
}
