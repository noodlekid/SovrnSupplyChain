"use client"

import { Check, Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"
import type { WorkflowStep } from "@/lib/purchaser/types"

type VerificationTimelineProps = {
  steps: WorkflowStep[]
}

export function VerificationTimeline({ steps }: VerificationTimelineProps) {
  return (
    <ol className="flex flex-col gap-1" aria-label="Verification progress">
      {steps.map((step) => {
        const isActive = step.status === "active"
        const isDone = step.status === "done"
        return (
          <li
            key={step.id}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 transition-colors",
              isActive && "bg-brand/10",
            )}
          >
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px]",
                isDone && "border-brand/50 bg-brand/20 text-brand",
                isActive && "border-brand bg-brand text-black",
                !isDone && !isActive && "border-white/15 text-text-primary",
              )}
              aria-hidden
            >
              {isDone ? (
                <Check className="size-3" />
              ) : isActive ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <span className="size-1.5 rounded-full bg-current" />
              )}
            </span>
            <span
              className={cn(
                "text-sm leading-tight transition-colors",
                isActive && "font-medium text-white",
                isDone && "text-text-secondary/85",
                !isDone && !isActive && "text-text-primary",
              )}
            >
              {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
