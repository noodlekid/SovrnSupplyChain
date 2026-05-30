"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { RotateCcw, ShieldCheck, SkipForward } from "lucide-react";

import { cn } from "@/lib/utils";
import type { VerificationPayload } from "@/lib/purchaser/attestation-schema";
import { computeSealViewModel } from "@/lib/purchaser/compute-seal";

import { SealLoader, type LoaderStep } from "./SealLoader";
import { SealResultHero } from "./SealResultHero";
import { AnomaliesPanel } from "./AnomaliesPanel";
import { CanadianContentDonut } from "./CanadianContentDonut";
import { SupplyChainPanel } from "./SupplyChainPanel";

interface SealVerificationExperienceProps {
  payload: VerificationPayload;
}

type Phase = "loading" | "result";

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function SealVerificationExperience({
  payload,
}: SealVerificationExperienceProps): React.ReactElement {
  const model = useMemo(() => computeSealViewModel(payload), [payload]);

  const stepDefs = useMemo(
    () => [
      { id: "resolve", label: "Resolving attestation chain…" },
      { id: "signatures", label: "Verifying Ed25519 signatures…" },
      { id: "registry", label: "Checking supplier registry…" },
      { id: "quantities", label: "Reconciling quantities across tiers…" },
      { id: "content", label: "Computing Canadian content…" },
      { id: "designation", label: "Determining designation…" },
    ],
    [],
  );

  const buildInitialSteps = useCallback(
    (): LoaderStep[] => stepDefs.map((s) => ({ ...s, status: "pending" as const })),
    [stepDefs],
  );

  const [phase, setPhase] = useState<Phase>("loading");
  const [steps, setSteps] = useState<LoaderStep[]>(buildInitialSteps);
  const runIdRef = useRef(0);

  const setStepStatus = useCallback(
    (id: string, status: LoaderStep["status"]) => {
      setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    },
    [],
  );

  const runWorkflow = useCallback(async () => {
    const token = ++runIdRef.current;
    const alive = (): boolean => token === runIdRef.current;

    setPhase("loading");
    setSteps(buildInitialSteps());
    await sleep(500);

    for (const step of stepDefs) {
      if (!alive()) return;
      setStepStatus(step.id, "active");
      await sleep(850);
      if (!alive()) return;
      setStepStatus(step.id, "done");
      await sleep(150);
    }

    if (!alive()) return;
    await sleep(400);
    if (!alive()) return;
    setPhase("result");
  }, [buildInitialSteps, setStepStatus, stepDefs]);

  const skipToResults = useCallback(() => {
    runIdRef.current++;
    setSteps(stepDefs.map((s) => ({ ...s, status: "done" as const })));
    setPhase("result");
  }, [stepDefs]);

  useEffect(() => {
    void runWorkflow();
    return () => {
      runIdRef.current++;
    };
  }, [runWorkflow]);

  const doneCount = steps.filter((s) => s.status === "done").length;
  const progress = doneCount / steps.length;

  return (
    <main className="min-h-screen bg-black text-text-secondary">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(239,68,68,0.07),transparent_55%)]"
      />

      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/80 px-5 py-3.5 backdrop-blur-md">
        <Link
          href="/scan"
          className="flex items-center gap-3 transition-opacity duration-300 hover:opacity-80"
        >
          <span className="flex size-8 items-center justify-center rounded-lg border border-brand/40 bg-brand/10">
            <ShieldCheck className="size-4 text-brand" />
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight text-white">
              {model.productName}
            </p>
            <p className="font-mono text-[11px] tracking-[0.18em] text-text-primary">
              ATTESTATION · {model.productId}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void runWorkflow()}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-white/10"
          >
            <RotateCcw className="size-3.5" />
            Restart
          </button>
          {phase === "loading" && (
            <button
              type="button"
              onClick={skipToResults}
              className="flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/15 px-3 py-1.5 text-xs font-medium text-brand transition-all hover:bg-brand/20 hover:shadow-glow"
            >
              <SkipForward className="size-3.5" />
              Skip
            </button>
          )}
        </div>
      </header>

      {phase === "loading" ? (
        <SealLoader steps={steps} progress={progress} />
      ) : (
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-5 pb-24 pt-10 duration-700 animate-in fade-in slide-in-from-bottom-4">
          <SealResultHero model={model} />

          <SectionDivider label="Security scan" />
          <AnomaliesPanel anomalies={model.anomalies} />

          <SectionDivider label="Canadian content" />
          <CanadianContentDonut
            byCountry={model.byCountry}
            materialsTotal={model.materialsTotal}
            labourTotal={model.labourTotal}
            isVoid={model.isVoid}
          />

          <SectionDivider label="Supply chain" />
          <SupplyChainPanel tiers={model.tiers} />
        </div>
      )}
    </main>
  );
}

function SectionDivider({ label }: { label: string }): React.ReactElement {
  return (
    <div className={cn("mt-12 mb-5 flex items-center gap-4")}>
      <span className="h-px flex-1 bg-white/10" />
      <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-primary">
        {label}
      </span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

export default SealVerificationExperience;
