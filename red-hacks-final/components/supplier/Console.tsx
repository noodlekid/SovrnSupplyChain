"use client";
/* =========================================================================
   PROVENANCE // terminal console strip
   ========================================================================= */
import { useEffect, useRef } from "react";

import type { LogLine } from "@/lib/supplier/types";

import { Icon, StatusDot } from "./primitives";

const lvlColor: Record<LogLine["lvl"], string> = {
  ok: "var(--ok)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  info: "var(--txt-2)",
  sys: "var(--accent)",
};

export function Console({
  lines,
  open,
  setOpen,
}: {
  lines: LogLine[];
  open: boolean;
  setOpen: (o: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [lines, open]);

  return (
    <div style={{ borderTop: "1px solid var(--line)", background: "var(--canvas)", flex: "none" }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 14px",
          background: "var(--panel)",
          borderStyle: "solid",
          borderColor: "var(--line)",
          borderWidth: open ? "0 0 1px 0" : "0",
          cursor: "pointer",
          font: "inherit",
          color: "var(--txt-2)",
        }}
      >
        <Icon name={open ? "chevD" : "chevR"} size={12} />
        <span
          className="mono"
          style={{ fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase" }}
        >
          Verification console
        </span>
        <span className="mono" style={{ fontSize: 10, color: "var(--txt-dim)" }}>
          {lines.length}
        </span>
        <span style={{ flex: 1 }} />
        <StatusDot status="verified" label="registry synced" size={6} />
      </button>
      {open && (
        <div
          ref={ref}
          className="scroll"
          style={{
            height: 124,
            overflowY: "auto",
            padding: "8px 14px",
            fontFamily: "var(--mono)",
            fontSize: 11.5,
            lineHeight: 1.65,
          }}
        >
          {lines.map((l, i) => (
            <div key={i} style={{ display: "flex", gap: 10, whiteSpace: "pre-wrap" }}>
              <span style={{ color: "var(--txt-dim)", flex: "none" }}>{l.t}</span>
              <span style={{ color: lvlColor[l.lvl] || "var(--txt-2)", flex: "none", width: 44 }}>
                [{l.lvl}]
              </span>
              <span style={{ color: "var(--txt-2)" }}>{l.msg}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Console;
