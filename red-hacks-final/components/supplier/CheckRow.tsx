/* =========================================================================
   PROVENANCE // integrity-check row (shared by Inspector + NodeDetail)
   ========================================================================= */
import type { Check } from "@/lib/supplier/types";

import { Icon, statusColor } from "./primitives";

export function CheckRow({ c }: { c: Check }) {
  const icon = c.status === "pass" ? "check" : c.status === "warn" ? "warn" : "cross";
  return (
    <div
      style={{
        display: "flex",
        gap: 9,
        padding: "9px 0",
        borderBottom: "1px solid var(--line)",
      }}
    >
      <span
        style={{
          width: 18,
          height: 18,
          borderRadius: 4,
          display: "grid",
          placeItems: "center",
          flex: "none",
          marginTop: 1,
          color: statusColor(c.status),
          background: `color-mix(in oklab, ${statusColor(c.status)} 15%, transparent)`,
        }}
      >
        <Icon name={icon} size={11} />
      </span>
      <div style={{ flex: 1 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--txt-1)" }}>
            {c.label}
          </span>
          <span
            className="mono"
            style={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: statusColor(c.status),
              textTransform: "uppercase",
            }}
          >
            {c.status}
          </span>
        </div>
        <div
          style={{
            fontSize: 10.5,
            color: "var(--txt-dim)",
            lineHeight: 1.4,
            marginTop: 2,
          }}
        >
          {c.detail}
        </div>
      </div>
    </div>
  );
}

export default CheckRow;
