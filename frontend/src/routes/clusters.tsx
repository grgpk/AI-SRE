import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plug, RefreshCw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { StatusDot } from "@/components/ui/status-dot";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useSelectedCluster } from "@/components/cluster-context";
import { timeAgo } from "@/lib/utils";

function statusTone(status: string): "ok" | "crit" | "warn" | "dim" {
  if (status === "connected") return "ok";
  if (status === "error") return "crit";
  if (status === "pending") return "warn";
  return "dim";
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="eyebrow">{label}</span>
      {children}
      {hint ? <span className="text-xs text-dim">{hint}</span> : null}
    </label>
  );
}

function ConnectForm() {
  const queryClient = useQueryClient();
  const { setClusterId } = useSelectedCluster();
  const [name, setName] = React.useState("");
  const [context, setContext] = React.useState("");

  const contexts = useQuery({ queryKey: ["contexts"], queryFn: api.contexts, retry: false });
  const contextOptions = React.useMemo(() => {
    const names = contexts.data?.contexts ?? [];
    return [...names.map((c) => ({ value: c, label: c })), { value: "in-cluster", label: "in-cluster (service account)" }];
  }, [contexts.data]);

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
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>
          <span className="flex items-center gap-2">
            <Plug className="h-3.5 w-3.5" /> Connect a cluster
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field label="Display name">
          <Input
            placeholder="kind-ai-sre"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field
          label="Kubeconfig context"
          hint={
            contexts.isError
              ? "Server kubeconfig unavailable — type a context name below."
              : "Read from the server's kubeconfig."
          }
        >
          {contexts.isError ? (
            <Input
              placeholder="kind-ai-sre  ·  or in-cluster"
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />
          ) : (
            <Select
              value={context}
              onValueChange={setContext}
              options={contextOptions}
              placeholder="Choose a context"
              ariaLabel="Kubeconfig context"
              className="w-full"
            />
          )}
        </Field>
        <Button disabled={!name || !context || create.isPending} onClick={() => create.mutate()}>
          {create.isPending ? <Spinner /> : null} Connect &amp; sync
        </Button>
        {create.isError ? (
          <span className="font-mono text-xs text-crit">{(create.error as ApiError).message}</span>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function ClustersPage() {
  const queryClient = useQueryClient();
  const { clusterId, setClusterId } = useSelectedCluster();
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
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-3">
        {isLoading ? (
          <Spinner className="text-signal" />
        ) : clusters && clusters.length > 0 ? (
          clusters.map((c) => {
            const selected = c.id === clusterId;
            return (
              <Card
                key={c.id}
                className={
                  selected
                    ? "border-signal/30 shadow-glow"
                    : "transition-colors hover:border-line"
                }
              >
                <CardContent className="flex items-center justify-between gap-4 py-4">
                  <button
                    className="flex min-w-0 items-start gap-3 text-left"
                    onClick={() => setClusterId(c.id)}
                  >
                    <StatusDot
                      tone={statusTone(c.status)}
                      pulse={c.status === "pending"}
                      className="mt-1.5"
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-medium hover:text-signal">
                        {c.name}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-dim">{c.context}</div>
                      {c.status_message ? (
                        <div className="mt-1 font-mono text-xs text-crit">{c.status_message}</div>
                      ) : null}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden text-right sm:block">
                      <Badge variant={c.status === "connected" ? "ok" : c.status === "error" ? "crit" : "warn"}>
                        {c.status}
                      </Badge>
                      <div className="mt-1 font-mono text-xs text-dim">
                        {timeAgo(c.last_synced_at)}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={sync.isPending}
                      onClick={() => sync.mutate(c.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Sync
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-panel/40 py-16 text-center text-sm text-muted">
            No clusters yet. Connect one to start collecting inventory.
          </div>
        )}
      </div>
      <ConnectForm />
    </div>
  );
}
