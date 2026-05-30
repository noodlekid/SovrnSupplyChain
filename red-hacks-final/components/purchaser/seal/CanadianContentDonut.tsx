"use client";

import { useMemo } from "react";

import { cn } from "@/lib/utils";
import {
  formatCad,
  formatPercent,
  type CountrySlice,
} from "@/lib/purchaser/compute-seal";

interface CanadianContentDonutProps {
  byCountry: CountrySlice[];
  materialsTotal: number;
  labourTotal: number;
  isVoid: boolean;
}

// Greys for non-Canadian slices (Canadian always uses brand red).
const FOREIGN_FILLS = ["#9a978d", "#6a675f", "#46443e", "#7c7a72", "#2f2e29"];
const RADIUS = 58;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function fillFor(slice: CountrySlice, foreignIndex: number): string {
  if (slice.isCanadian) return "var(--color-brand)";
  return FOREIGN_FILLS[foreignIndex % FOREIGN_FILLS.length] ?? FOREIGN_FILLS[0];
}

export function CanadianContentDonut({
  byCountry,
  materialsTotal,
  labourTotal,
  isVoid,
}: CanadianContentDonutProps): React.ReactElement {
  const canadianPct = useMemo(
    () => byCountry.find((c) => c.isCanadian)?.pct ?? 0,
    [byCountry],
  );

  const segments = useMemo(() => {
    let accumulated = 0;
    let foreignIndex = 0;
    return byCountry.map((slice) => {
      const length = slice.pct * CIRCUMFERENCE;
      const offset = -accumulated;
      accumulated += length;
      const fill = fillFor(slice, slice.isCanadian ? 0 : foreignIndex);
      if (!slice.isCanadian) foreignIndex += 1;
      return { slice, length, offset, fill };
    });
  }, [byCountry]);

  return (
    <div className="flex flex-wrap items-center justify-center gap-8">
      <div className="relative size-[150px] flex-none">
        <svg className="size-full -rotate-90" viewBox="0 0 150 150" aria-hidden>
          {segments.map(({ slice, length, offset, fill }) => (
            <circle
              key={slice.code}
              cx="75"
              cy="75"
              r={RADIUS}
              fill="none"
              stroke={fill}
              strokeWidth="16"
              strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
              strokeDashoffset={offset}
              opacity={slice.isCanadian && isVoid ? 0.4 : 1}
            />
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <span className="block font-mono text-[24px] font-medium text-white">
              {isVoid ? "—" : formatPercent(canadianPct)}
            </span>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-text-primary">
              Canadian
            </span>
          </div>
        </div>
      </div>

      <div className="grid min-w-[220px] flex-1 gap-2.5">
        {segments.map(({ slice, fill }) => (
          <div
            key={slice.code}
            className="grid grid-cols-[12px_1fr_auto] items-center gap-3 text-sm"
          >
            <span
              className="size-3 rounded-sm"
              style={{
                background: fill,
                opacity: slice.isCanadian && isVoid ? 0.4 : 1,
              }}
            />
            <span className="text-text-secondary/85">{slice.country}</span>
            <span className="font-mono text-[12.5px] text-text-primary">
              {formatPercent(slice.pct)} · {formatCad(slice.amount)}
            </span>
          </div>
        ))}

        <div
          className={cn(
            "mt-1 grid grid-cols-[12px_1fr_auto] items-center gap-3 border-t border-white/10 pt-2.5",
          )}
        >
          <span />
          <span className="font-mono text-[12px] text-text-primary">
            Materials / Labour
          </span>
          <span className="font-mono text-[12.5px] text-text-secondary/85">
            {formatCad(materialsTotal)} / {formatCad(labourTotal)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default CanadianContentDonut;
