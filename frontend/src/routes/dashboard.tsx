import * as React from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, ServerOff } from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { StatusDot } from "@/components/ui/status-dot";
import { MetricTile } from "@/components/metric-tile";
import { HealthHero } from "@/components/health-hero";
import { useSelectedCluster } from "@/components/cluster-context";

function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-panel/40 py-20 text-center">
      <ServerOff className="h-7 w-7 text-dim" />
      <div className="font-display text-base font-medium">{title}</div>
      <div className="max-w-sm text-sm text-muted">{children}</div>
    </div>
  );
}

export function DashboardPage() {
  const { clusterId } = useSelectedCluster();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["summary", clusterId],
    queryFn: () => api.summary(clusterId!),
    enabled: clusterId !== null,
    refetchInterval: 15000,
  });

  const kindBars = React.useMemo(() => {
    if (!data) return [];
    const entries = Object.entries(data.counts_by_kind).toSorted((a, b) => b[1] - a[1]);
    const max = entries.length ? entries[0][1] : 1;
    return entries.map(([kind, n]) => ({ kind, n, pct: Math.round((n / max) * 100) }));
  }, [data]);

  if (clusterId === null)
    return (
      <EmptyState title="No cluster connected">
        Connect your first cluster to start collecting inventory.{" "}
        <Link to="/clusters" className="text-signal hover:underline">
          Go to Clusters →
        </Link>
      </EmptyState>
    );
  if (isLoading)
    return (
      <div className="flex items-center gap-2 text-muted">
        <Spinner className="text-signal" /> Reading cluster inventory…
      </div>
    );
  if (isError) return <div className="font-mono text-sm text-crit">{(error as Error).message}</div>;
  if (!data) return null;

  const workloads = (data.counts_by_kind.Deployment ?? 0) + (data.counts_by_kind.StatefulSet ?? 0);

  return (
    <div className="flex flex-col gap-6">
      <HealthHero
        podHealthy={data.pod_healthy}
        podTotal={data.pod_total}
        unhealthy={data.pod_unhealthy}
        lastSynced={data.last_synced_at}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <MetricTile label="Nodes" value={data.node_count} index={0} />
        <MetricTile label="Namespaces" value={data.namespace_count} index={1} />
        <MetricTile label="Pods" value={data.pod_total} index={2} />
        <MetricTile label="Ready" value={data.pod_healthy} tone="ok" index={3} />
        <MetricTile
          label="Failing"
          value={data.pod_unhealthy}
          tone={data.pod_unhealthy > 0 ? "crit" : "default"}
          index={4}
        />
        <MetricTile label="Workloads" value={workloads} index={5} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
        {/* Incident panel */}
        <Card>
          <CardHeader>
            <CardTitle className={data.broken_pods.length > 0 ? "text-crit" : undefined}>
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5" />
                Active incidents
              </span>
            </CardTitle>
            <span className="font-mono text-xs text-dim">{data.broken_pods.length}</span>
          </CardHeader>
          <CardContent>
            {data.broken_pods.length > 0 ? (
              <ul className="flex flex-col divide-y divide-hairline">
                {data.broken_pods.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <StatusDot tone="crit" pulse />
                      <span className="truncate font-mono text-sm">
                        <span className="text-dim">{p.namespace}/</span>
                        {p.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-crit">{p.status_summary}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-2 py-6 font-mono text-sm text-ok">
                <StatusDot tone="ok" /> No failing workloads detected.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Inventory distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Inventory by kind</CardTitle>
            <Link
              to="/inventory"
              className="flex items-center gap-1 font-mono text-xs text-signal hover:underline"
            >
              Explore <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2">
              {kindBars.map(({ kind, n, pct }) => (
                <li key={kind} className="flex items-center gap-3">
                  <span className="w-40 shrink-0 truncate text-sm text-muted">{kind}</span>
                  <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-elevated">
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-signal/70"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span className="w-8 shrink-0 text-right font-mono text-xs tabular-nums text-foreground">
                    {n}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
