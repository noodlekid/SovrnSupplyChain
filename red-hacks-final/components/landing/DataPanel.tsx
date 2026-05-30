import { cn } from "@/lib/utils";

interface TicketRow {
  label: string;
  value: string;
}

interface ThroughputBar {
  value: number;
}

interface DataPanelProps {
  ticket?: TicketRow[];
  throughput?: ThroughputBar[];
  className?: string;
}

const DEFAULT_TICKET: TicketRow[] = [
  { label: "STATUS", value: "Verified" },
  { label: "ROOT", value: "Drone Assembly" },
  { label: "CONTENT", value: "Made in Canada" },
  { label: "RISK", value: "0 Critical" },
];

const DEFAULT_THROUGHPUT: ThroughputBar[] = [
  { value: 98 },
  { value: 64 },
  { value: 51 },
  { value: 0 },
];

function TicketColumn({ rows }: { rows: TicketRow[] }) {
  return (
    <div className="flex-1">
      <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-3">
        <span className="font-mono text-label-md tracking-[0.18em] text-brand">
          LIVE CHAIN
        </span>
        <span
          aria-hidden
          className="h-1.5 w-1.5 animate-pulse_dot rounded-full bg-brand shadow-glow"
        />
      </div>

      <dl className="space-y-2 font-mono text-label-md">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4">
            <dt className="tracking-[0.18em] text-text-primary">{row.label}</dt>
            <dd className="text-right text-text-secondary">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ThroughputColumn({ bars }: { bars: ThroughputBar[] }) {
  const max = Math.max(...bars.map((bar) => bar.value), 100);

  return (
    <div className="flex-1">
      <div className="mb-3 border-b border-white/10 pb-3">
        <span className="font-mono text-label-md tracking-[0.18em] text-text-primary">
          ATTESTATION GRAPH
        </span>
      </div>

      <ul className="space-y-2">
        {bars.map((bar, idx) => {
          const percent = Math.max(4, (bar.value / max) * 100);
          return (
            <li
              key={`bar-${idx}-${bar.value}`}
              className="flex items-center gap-3"
            >
              <div className="relative h-[3px] flex-1 overflow-hidden bg-white/8">
                <span
                  className="absolute inset-y-0 left-0 bg-brand shadow-glow"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="w-6 text-right font-mono text-label-md text-text-secondary">
                {bar.value}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function DataPanel({
  ticket = DEFAULT_TICKET,
  throughput = DEFAULT_THROUGHPUT,
  className,
}: DataPanelProps) {
  return (
    <div
      className={cn(
        "flex w-full max-w-[460px] flex-col gap-6 pt-6 sm:flex-row sm:gap-12",
        className,
      )}
    >
      <TicketColumn rows={ticket} />
      <ThroughputColumn bars={throughput} />
    </div>
  );
}

export default DataPanel;
