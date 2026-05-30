"use client";

import { CheckCircle2, MapPin, ShieldAlert } from "lucide-react";

import { cn } from "@/lib/utils";
import type { SealViewModel } from "@/lib/purchaser/compute-seal";

interface SealResultHeroProps {
  model: SealViewModel;
}

const RING_TEXT_CLEAN =
  "· CRYPTOGRAPHICALLY VERIFIED · CANADIAN PROVENANCE REGISTRY · ATTESTATION CHAIN · ";
const RING_TEXT_VOID =
  "· VERIFICATION FAILED · INTEGRITY COMPROMISED · DO NOT TRUST · ";

export function SealResultHero({ model }: SealResultHeroProps): React.ReactElement {
  const { isVoid, canadianContentPercent } = model;

  return (
    <header className="flex flex-col items-center gap-10 lg:flex-row lg:items-center lg:gap-14">
      <Medallion isVoid={isVoid} percent={canadianContentPercent} />

      <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
        <span className="font-mono text-label-md uppercase tracking-[0.32em] text-text-primary">
          Country-of-origin determination
        </span>

        <h1
          className={cn(
            "mt-4 font-sans text-[40px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[56px]",
            isVoid ? "text-brand" : "text-white",
          )}
        >
          {isVoid ? (
            "Cannot Certify"
          ) : (
            <>
              Made in <span className="text-brand">Canada</span>
            </>
          )}
        </h1>

        <p className="mt-4 max-w-[42ch] text-body-md text-text-secondary/70">
          {isVoid
            ? "The attestation chain failed verification. This product cannot be certified for country-of-origin and must not be trusted for procurement."
            : "The signed attestation chain resolves to a Canadian last transformation with verified suppliers at every tier."}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
          <Chip
            tone={isVoid ? "bad" : "ok"}
            icon={
              isVoid ? (
                <ShieldAlert className="size-3.5" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )
            }
          >
            <b className="font-medium text-white">
              {model.signaturesValid}/{model.signaturesTotal}
            </b>{" "}
            signatures valid
          </Chip>

          <Chip tone="neutral" icon={<MapPin className="size-3.5" />}>
            Last transformation{" "}
            <b className="font-medium text-white">{model.lastTransformationCountry}</b>
          </Chip>
        </div>
      </div>
    </header>
  );
}

interface MedallionProps {
  isVoid: boolean;
  percent: number;
}

function Medallion({ isVoid, percent }: MedallionProps): React.ReactElement {
  return (
    <div
      className={cn(
        "relative grid size-[260px] flex-none place-items-center sm:size-[300px]",
      )}
    >
      <svg className="absolute inset-0 size-full" viewBox="0 0 340 340" aria-hidden>
        <defs>
          <path
            id="seal-ring-path"
            d="M 170,170 m -132,0 a 132,132 0 1,1 264,0 a 132,132 0 1,1 -264,0"
          />
        </defs>
        <circle
          cx="170"
          cy="170"
          r="166"
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1"
        />
        <circle
          cx="170"
          cy="170"
          r="150"
          fill="none"
          stroke={isVoid ? "rgba(239,68,68,0.4)" : "rgba(255,255,255,0.1)"}
          strokeWidth="1"
        />
        <text
          className="font-mono uppercase"
          style={{ fontSize: "10.5px", letterSpacing: "0.32em" }}
          fill={isVoid ? "var(--color-brand)" : "var(--color-text-primary)"}
        >
          <textPath href="#seal-ring-path" startOffset="0">
            {isVoid ? RING_TEXT_VOID : RING_TEXT_CLEAN}
          </textPath>
        </text>
      </svg>

      <div
        className={cn(
          "flex size-[68%] flex-col items-center justify-center gap-1 rounded-full border bg-white/[0.03]",
          isVoid
            ? "border-brand/50 shadow-[0_0_30px_-8px_rgba(239,68,68,0.6)]"
            : "border-white/12 shadow-glow",
        )}
      >
        {isVoid ? (
          <>
            <span className="-rotate-[13deg] rounded-md border-[3px] border-brand px-4 py-1 font-sans text-[30px] font-bold uppercase tracking-[0.14em] text-brand sm:text-[34px]">
              Void
            </span>
            <span className="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-text-primary">
              Not certified
            </span>
          </>
        ) : (
          <>
            <span className="font-mono text-[52px] font-medium leading-none tracking-tight text-white sm:text-[58px]">
              {percent.toFixed(1)}%
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-primary">
              Canadian
            </span>
          </>
        )}
      </div>
    </div>
  );
}

type ChipTone = "ok" | "bad" | "neutral";

interface ChipProps {
  tone: ChipTone;
  icon: React.ReactNode;
  children: React.ReactNode;
}

function Chip({ tone, icon, children }: ChipProps): React.ReactElement {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11.5px] tracking-[0.02em]",
        tone === "ok" && "border-emerald-500/30 bg-emerald-500/5 text-text-secondary/80",
        tone === "bad" && "border-brand/40 bg-brand/10 text-brand",
        tone === "neutral" && "border-white/12 bg-white/[0.03] text-text-secondary/80",
      )}
    >
      <span className={cn(tone === "ok" && "text-emerald-400")}>{icon}</span>
      {children}
    </span>
  );
}

export default SealResultHero;
