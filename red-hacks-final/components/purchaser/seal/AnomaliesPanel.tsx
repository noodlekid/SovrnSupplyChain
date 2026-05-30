"use client";

import { CheckCircle2, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Anomaly } from "@/lib/purchaser/attestation-schema";

interface AnomaliesPanelProps {
  anomalies: Anomaly[];
}

export function AnomaliesPanel({ anomalies }: AnomaliesPanelProps): React.ReactElement {
  const hasAnomalies = anomalies.length > 0;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border",
        hasAnomalies ? "border-brand/40 bg-brand/[0.05]" : "border-white/10 bg-white/[0.03]",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3 border-b px-5 py-4",
          hasAnomalies ? "border-brand/30" : "border-white/10",
        )}
      >
        <span
          className={cn(
            "flex size-7 flex-none items-center justify-center rounded-md",
            hasAnomalies ? "bg-brand text-white" : "bg-emerald-500/15 text-emerald-400",
          )}
        >
          {hasAnomalies ? (
            <TriangleAlert className="size-4" />
          ) : (
            <CheckCircle2 className="size-4" />
          )}
        </span>
        <div>
          <p className={cn("text-sm font-semibold", hasAnomalies ? "text-brand" : "text-white")}>
            {hasAnomalies ? "Anomalies detected" : "No anomalies detected"}
          </p>
          <p className="text-[12.5px] text-text-secondary/65">
            {hasAnomalies
              ? `${anomalies.length} finding${anomalies.length > 1 ? "s" : ""} — do not trust this product for procurement.`
              : "Signatures, supplier registry and quantity reconciliation all passed automated checks."}
          </p>
        </div>
      </div>

      {hasAnomalies && (
        <ul className="divide-y divide-brand/20">
          {anomalies.map((anomaly, index) => (
            <li
              key={anomaly.attestation_id ?? `${anomaly.type}-${index}`}
              className="px-5 py-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13.5px] font-semibold text-white">{anomaly.title}</p>
                <span
                  className={cn(
                    "flex-none rounded border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em]",
                    anomaly.severity === "critical"
                      ? "border-brand/50 text-brand"
                      : "border-amber-500/40 text-amber-400",
                  )}
                >
                  {anomaly.severity}
                </span>
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-text-secondary/70">
                {anomaly.detail}
              </p>
              {(anomaly.supplier_id || anomaly.attestation_id) && (
                <p className="mt-2 font-mono text-[10.5px] tracking-[0.04em] text-text-primary">
                  {[anomaly.supplier_id, anomaly.attestation_id].filter(Boolean).join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default AnomaliesPanel;
