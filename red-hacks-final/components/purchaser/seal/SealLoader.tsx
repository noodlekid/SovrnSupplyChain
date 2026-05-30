"use client";

import { Check, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

export type LoaderStepStatus = "pending" | "active" | "done";

export interface LoaderStep {
  id: string;
  label: string;
  status: LoaderStepStatus;
}

interface SealLoaderProps {
  steps: LoaderStep[];
  /** Completion fraction, 0..1. */
  progress: number;
}

const RING_RADIUS = 86;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function SealLoader({ steps, progress }: SealLoaderProps): React.ReactElement {
  const clamped = Math.min(1, Math.max(0, progress));
  const dashOffset = RING_CIRCUMFERENCE * (1 - clamped);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-12 px-6 py-16">
      <div className="flex flex-col items-center gap-6 text-center">
        <span className="font-mono text-label-md uppercase tracking-[0.42em] text-text-primary">
          Verifying provenance
        </span>

        <div className="relative size-[200px]">
          <svg className="size-full -rotate-90" viewBox="0 0 200 200" aria-hidden>
            <circle
              cx="100"
              cy="100"
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="3"
            />
            <circle
              cx="100"
              cy="100"
              r={RING_RADIUS}
              fill="none"
              stroke="var(--color-brand)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              className="drop-shadow-[0_0_8px_rgba(239,68,68,0.7)] transition-[stroke-dashoffset] duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-mono text-[34px] font-medium tracking-tight text-white">
              {Math.round(clamped * 100)}%
            </span>
          </div>
        </div>
      </div>

      <ol className="flex w-full max-w-md flex-col gap-1.5">
        {steps.map((step) => (
          <li
            key={step.id}
            className={cn(
              "flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors duration-300",
              step.status === "done" && "border-white/10 bg-white/[0.03]",
              step.status === "active" && "border-brand/40 bg-brand/[0.06]",
              step.status === "pending" && "border-transparent bg-transparent",
            )}
          >
            <span className="flex size-5 items-center justify-center">
              {step.status === "done" ? (
                <Check className="size-4 text-emerald-400" />
              ) : step.status === "active" ? (
                <Loader2 className="size-4 animate-spin text-brand" />
              ) : (
                <span className="size-1.5 rounded-full bg-white/20" />
              )}
            </span>
            <span
              className={cn(
                "font-mono text-[13px] tracking-[0.02em] transition-colors duration-300",
                step.status === "done" && "text-text-secondary/70",
                step.status === "active" && "text-white",
                step.status === "pending" && "text-text-primary/60",
              )}
            >
              {step.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default SealLoader;
