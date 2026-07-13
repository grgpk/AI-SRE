import { cn } from "@/lib/utils";

type Tone = "ok" | "crit" | "warn" | "signal" | "dim";

const TONE: Record<Tone, string> = {
  ok: "var(--ok)",
  crit: "var(--crit)",
  warn: "var(--warn)",
  signal: "var(--signal)",
  dim: "var(--dim)",
};

/** A small status indicator. `pulse` adds a soft ring animation for live/critical states. */
export function StatusDot({
  tone,
  pulse = false,
  className,
}: {
  tone: Tone;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2 w-2 shrink-0 rounded-full", pulse && "animate-pulse-dot", className)}
      style={
        {
          background: TONE[tone],
          // Pulse ring color, consumed by the pulse-dot keyframes.
          "--pulse-color": `color-mix(in srgb, ${TONE[tone]} 55%, transparent)`,
        } as React.CSSProperties
      }
    />
  );
}
