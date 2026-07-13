import { cn } from "@/lib/utils";

/** A single telemetry readout: mono figure over a labelled baseline. */
export function MetricTile({
  label,
  value,
  tone = "default",
  index = 0,
}: {
  label: string;
  value: number | string;
  tone?: "default" | "ok" | "crit" | "warn" | "signal";
  index?: number;
}) {
  const toneClass = {
    default: "text-foreground",
    ok: "text-ok",
    crit: "text-crit",
    warn: "text-warn",
    signal: "text-signal",
  }[tone];

  return (
    <div
      className="animate-fade-up rounded-lg border border-hairline bg-panel p-4 shadow-panel"
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <div className="eyebrow">{label}</div>
      <div className={cn("mt-3 font-mono text-3xl font-medium tabular-nums", toneClass)}>
        {value}
      </div>
    </div>
  );
}
