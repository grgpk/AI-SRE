import { cn, timeAgo } from "@/lib/utils";

interface HeroProps {
  podHealthy: number;
  podTotal: number;
  unhealthy: number;
  lastSynced: string | null;
}

/** The signature: a radar dial reading overall pod health, with a live verdict. */
export function HealthHero({ podHealthy, podTotal, unhealthy, lastSynced }: HeroProps) {
  const ratio = podTotal > 0 ? podHealthy / podTotal : 1;
  const pct = Math.round(ratio * 100);
  const verdict =
    unhealthy === 0 ? "All systems nominal" : `${unhealthy} workload${unhealthy > 1 ? "s" : ""} need attention`;
  const tone = unhealthy === 0 ? "ok" : "crit";
  const ring = tone === "ok" ? "var(--ok)" : "var(--crit)";

  return (
    <section className="relative overflow-hidden rounded-xl border border-hairline bg-panel px-7 py-6 shadow-panel">
      {/* ambient signal wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-30 blur-3xl"
        style={{ background: `radial-gradient(circle, ${ring}, transparent 70%)` }}
      />
      <div className="flex flex-wrap items-center gap-8">
        {/* Radar dial */}
        <div className="relative h-28 w-28 shrink-0">
          <div className="absolute inset-0 rounded-full border border-hairline" />
          <div className="absolute inset-2 rounded-full border border-hairline" />
          {/* progress ring via conic-gradient */}
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: `conic-gradient(${ring} ${pct * 3.6}deg, transparent 0deg)`,
              mask: "radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5px))",
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5px))",
            }}
          />
          {/* rotating sweep */}
          <div
            aria-hidden
            className="absolute inset-1 animate-radar rounded-full"
            style={{
              background: `conic-gradient(from 0deg, transparent 300deg, ${ring} 360deg)`,
              mask: "radial-gradient(farthest-side, transparent calc(100% - 10px), #000 0)",
              WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 10px), #000 0)",
              opacity: 0.5,
            }}
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl font-semibold tabular-nums">{pct}%</span>
            <span className="eyebrow mt-0.5">healthy</span>
          </div>
        </div>

        <div className="min-w-0">
          <div className="eyebrow">Cluster health</div>
          <div
            className={cn(
              "mt-2 font-display text-2xl font-semibold tracking-tight",
              tone === "ok" ? "text-ok" : "text-crit",
            )}
          >
            {verdict}
          </div>
          <p className="mt-1.5 font-mono text-sm text-muted">
            {podHealthy}/{podTotal} pods ready · synced {timeAgo(lastSynced)}
          </p>
        </div>
      </div>
    </section>
  );
}
