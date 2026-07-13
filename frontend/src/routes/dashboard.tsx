import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";
import { useSelectedCluster } from "@/components/cluster-context";
import { timeAgo } from "@/lib/utils";

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold">{value}</div>
      </CardContent>
    </Card>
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

  if (clusterId === null)
    return (
      <div className="text-sm text-muted-foreground">
        No cluster selected.{" "}
        <Link to="/clusters" className="underline">
          Connect a cluster
        </Link>{" "}
        to get started.
      </div>
    );
  if (isLoading)
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Spinner /> Loading inventory…
      </div>
    );
  if (isError) return <div className="text-danger">{(error as Error).message}</div>;
  if (!data) return null;

  const workloadCount =
    (data.counts_by_kind.Deployment ?? 0) + (data.counts_by_kind.StatefulSet ?? 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Cluster overview</h1>
        <span className="text-sm text-muted-foreground">
          Last synced {timeAgo(data.last_synced_at)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Nodes" value={data.node_count} />
        <Stat label="Namespaces" value={data.namespace_count} />
        <Stat label="Pods" value={data.pod_total} />
        <Stat label="Healthy pods" value={data.pod_healthy} />
        <Stat label="Unhealthy pods" value={data.pod_unhealthy} />
        <Stat label="Workloads" value={workloadCount} />
      </div>

      {data.broken_pods.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-danger">
              <AlertTriangle className="h-4 w-4" /> Broken pods ({data.broken_pods.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {data.broken_pods.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm">
                <span className="font-mono">
                  {p.namespace}/{p.name}
                </span>
                <Badge variant="danger">{p.status_summary}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Inventory by kind</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {Object.entries(data.counts_by_kind)
            .sort((a, b) => b[1] - a[1])
            .map(([kind, n]) => (
              <Badge key={kind} className="text-sm">
                {kind}: {n}
              </Badge>
            ))}
        </CardContent>
      </Card>
    </div>
  );
}
