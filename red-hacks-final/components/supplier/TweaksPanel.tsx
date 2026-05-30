"use client";
/* =========================================================================
   PROVENANCE // tweaks panel
   Local-state appearance controls (accent / density / default layout / console).
   The reference component's postMessage host protocol is Cursor-editor specific
   and intentionally dropped — values live in React state here.
   ========================================================================= */
import { useState } from "react";

import type { LayoutId } from "@/lib/supplier/types";

import { Icon } from "./primitives";

export type Density = "compact" | "regular" | "comfy";

export interface Tweaks {
  accent: string;
  density: Density;
  layout: LayoutId;
  console: boolean;
}

export function useTweaks(defaults: Tweaks): [Tweaks, <K extends keyof Tweaks>(key: K, val: Tweaks[K]) => void] {
  const [values, setValues] = useState<Tweaks>(defaults);
  const setTweak = <K extends keyof Tweaks>(key: K, val: Tweaks[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };
  return [values, setTweak];
}

const PANEL: React.CSSProperties = {
  position: "absolute",
  right: 16,
  bottom: 56,
  width: 250,
  background: "var(--panel-2)",
  border: "1px solid var(--line-2)",
  borderRadius: 12,
  boxShadow: "0 18px 50px -12px rgba(0,0,0,0.7)",
  padding: 14,
  zIndex: 60,
  display: "flex",
  flexDirection: "column",
  gap: 12,
};

function Section({ label }: { label: string }) {
  return (
    <div
      style={{
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color: "var(--txt-dim)",
      }}
    >
      {label}
    </div>
  );
}

function Radio<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (v: T) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <span style={{ fontSize: 11, color: "var(--txt-2)" }}>{label}</span>
      <div
        style={{
          display: "flex",
          gap: 3,
          padding: 3,
          background: "var(--canvas)",
          border: "1px solid var(--line)",
          borderRadius: 7,
        }}
      >
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            style={{
              flex: 1,
              padding: "5px 6px",
              borderRadius: 5,
              border: "none",
              cursor: "pointer",
              font: "inherit",
              fontSize: 10.5,
              fontWeight: value === o ? 600 : 400,
              textTransform: "capitalize",
              background: value === o ? "var(--accent)" : "transparent",
              color: value === o ? "#fff" : "var(--txt-dim)",
            }}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TweaksPanel({
  tweaks,
  setTweak,
  accentOptions,
  consoleOpen = false,
}: {
  tweaks: Tweaks;
  setTweak: <K extends keyof Tweaks>(key: K, val: Tweaks[K]) => void;
  accentOptions: string[];
  consoleOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const consoleLift = consoleOpen ? 148 : 0;
  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        title="Appearance"
        className="ctl-btn"
        style={{
          position: "absolute",
          right: 16,
          bottom: 16 + consoleLift,
          width: 34,
          height: 34,
          zIndex: 60,
          transition: "bottom .2s ease",
        }}
      >
        <Icon name="layers" size={15} />
      </button>
      {open && (
        <div style={{ ...PANEL, bottom: 56 + consoleLift }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <b style={{ fontSize: 12, color: "var(--txt-1)" }}>Tweaks</b>
            <button className="x-btn" onClick={() => setOpen(false)}>
              <Icon name="cross" size={11} />
            </button>
          </div>

          <Section label="Appearance" />
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span style={{ fontSize: 11, color: "var(--txt-2)" }}>Accent</span>
            <div style={{ display: "flex", gap: 6 }}>
              {accentOptions.map((c) => (
                <button
                  key={c}
                  onClick={() => setTweak("accent", c)}
                  aria-label={c}
                  style={{
                    flex: 1,
                    height: 30,
                    borderRadius: 6,
                    cursor: "pointer",
                    background: c,
                    border:
                      tweaks.accent === c
                        ? "2px solid var(--txt-1)"
                        : "1px solid var(--line-2)",
                  }}
                />
              ))}
            </div>
          </div>
          <Radio
            label="Density"
            value={tweaks.density}
            options={["compact", "regular", "comfy"]}
            onChange={(v) => setTweak("density", v)}
          />

          <Section label="Canvas" />
          <Radio
            label="Default layout"
            value={tweaks.layout}
            options={["flow", "ledger", "tree"]}
            onChange={(v) => setTweak("layout", v)}
          />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, color: "var(--txt-2)" }}>Show verification console</span>
            <button
              type="button"
              onClick={() => setTweak("console", !tweaks.console)}
              aria-pressed={tweaks.console}
              style={{
                width: 34,
                height: 19,
                borderRadius: 10,
                border: "none",
                cursor: "pointer",
                position: "relative",
                background: tweaks.console ? "var(--accent)" : "var(--panel-3)",
                transition: "background .15s",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 2,
                  left: tweaks.console ? 17 : 2,
                  width: 15,
                  height: 15,
                  borderRadius: "50%",
                  background: "#fff",
                  transition: "left .15s",
                }}
              />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default TweaksPanel;
