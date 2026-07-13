import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { useSelectedCluster } from "@/components/cluster-context";
import { timeAgo } from "@/lib/utils";

function statusVariant(status: string): "success" | "danger" | "warning" | "default" {
  if (status === "connected") return "success";
  if (status === "error") return "danger";
  if (status === "pending") return "warning";
  return "default";
}

function ConnectForm() {
  const queryClient = useQueryClient();
  const { setClusterId } = useSelectedCluster();
  const [name, setName] = React.useState("");
  const [context, setContext] = React.useState("");

  const contexts = useQuery({ queryKey: ["contexts"], queryFn: api.contexts, retry: false });

  const create = useMutation({
    mutationFn: () => api.createCluster({ name, context }),
    onSuccess: (cluster) => {
      queryClient.invalidateQueries({ queryKey: ["clusters"] });
      setClusterId(cluster.id);
      setName("");
      setContext("");
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect a cluster</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <input
          className="h-9 rounded-md border border-border bg-background px-3 text-sm"
          placeholder="Name (e.g. kind-ai-sre)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="flex flex-col gap-1">
          <input
            list="kube-contexts"
            className="h-9 rounded-md border border-border bg-background px-3 text-sm"
            placeholder="kubeconfig context (or 'in-cluster')"
            value={context}
            onChange={(e) => setContext(e.target.value)}
          />
          <datalist id="kube-contexts">
            {contexts.data?.contexts.map((c) => <option key={c} value={c} />)}
          </datalist>
          {contexts.isError && (
            <span className="text-xs text-muted-foreground">
              Could not read server kubeconfig — type a context name manually.
            </span>
          )}
        </div>
        <Button
          disabled={!name || !context || create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending && <Spinner />} Connect &amp; sync
        </Button>
        {create.isError && (
          <span className="text-sm text-danger">{(create.error as ApiError).message}</span>
        )}
      </CardContent>
    </Card>
  );
}

export function ClustersPage() {
  const queryClient = useQueryClient();
  const { setClusterId } = useSelectedCluster();
  const { data: clusters, isLoading } = useQuery({
    queryKey: ["clusters"],
    queryFn: api.listClusters,
    refetchInterval: 10000,
  });

  const sync = useMutation({
    mutationFn: (id: number) => api.syncCluster(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["clusters"] }),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-4">
        <h1 className="text-lg font-semibold">Clusters</h1>
        {isLoading ? (
          <Spinner />
        ) : clusters && clusters.length > 0 ? (
          clusters.map((c) => (
            <Card key={c.id}>
              <CardContent className="flex items-center justify-between py-4">
                <div className="flex flex-col gap-1">
                  <button
                    className="text-left font-medium hover:underline"
                    onClick={() => setClusterId(c.id)}
                  >
                    {c.name}
                  </button>
                  <span className="font-mono text-xs text-muted-foreground">{c.context}</span>
                  {c.status_message && (
                    <span className="text-xs text-danger">{c.status_message}</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    synced {timeAgo(c.last_synced_at)}
                  </span>
                  <Badge variant={statusVariant(c.status)}>{c.status}</Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={sync.isPending}
                    onClick={() => sync.mutate(c.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Sync now
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">
            No clusters yet. Connect one to start collecting inventory.
          </p>
        )}
      </div>
      <ConnectForm />
    </div>
  );
}
