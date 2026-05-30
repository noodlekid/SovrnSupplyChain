"use client";
/* =========================================================================
   PROVENANCE // view toggle (segmented)
   ========================================================================= */
import type { ViewId } from "@/lib/supplier/types";

import type { IconName } from "./primitives";
import { Icon } from "./primitives";

const ITEMS: { id: ViewId; label: string; icon: IconName }[] = [
  { id: "auditor", label: "Auditor", icon: "search" },
  { id: "supplier", label: "Supplier", icon: "pen" },
];

export function ViewToggle({
  view,
  setView,
}: {
  view: ViewId;
  setView: (v: ViewId) => void;
}) {
  return (
    <div className="view-toggle">
      {ITEMS.map((it) => (
        <button key={it.id} data-on={view === it.id} onClick={() => setView(it.id)}>
          <Icon name={it.icon} size={13} />
          {it.label}
        </button>
      ))}
    </div>
  );
}

export default ViewToggle;
