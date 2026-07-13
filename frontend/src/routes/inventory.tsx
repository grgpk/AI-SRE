import * as React from "react";
import { Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { HealthBadge } from "@/components/health";
import { useSelectedCluster } from "@/components/cluster-context";
import { timeAgo } from "@/lib/utils";

const PAGE = 50;

export function InventoryPage() {
  const { clusterId } = useSelectedCluster();
  const [kind, setKind] = React.useState<string>("");
  const [namespace, setNamespace] = React.useState<string>("");
  const [offset, setOffset] = React.useState(0);

  // Reset paging when filters change.
  React.useEffect(() => setOffset(0), [kind, namespace, clusterId]);

  const summary = useQuery({
    queryKey: ["summary", clusterId],
    queryFn: () => api.summary(clusterId!),
    enabled: clusterId !== null,
  });

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["inventory", clusterId, kind, namespace, offset],
    queryFn: () => api.inventory(clusterId!, { kind, namespace, limit: PAGE, offset }),
    enabled: clusterId !== null,
    placeholderData: keepPreviousData,
  });

  const namespaces = React.useMemo(() => {
    const set = new Set<string>();
    data?.items.forEach((r) => r.namespace && set.add(r.namespace));
    return Array.from(set).sort();
  }, [data]);

  if (clusterId === null)
    return (
      <div className="text-sm text-muted-foreground">
        No cluster selected.{" "}
        <Link to="/clusters" className="underline">
          Connect a cluster
        </Link>
        .
      </div>
    );

  const kinds = Object.keys(summary.data?.counts_by_kind ?? {}).sort();
  const total = data?.total ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Inventory</h1>
        <select
          className="h-9 rounded-md border border-border bg-background px-2 text-sm"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">All kinds</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <input
          className="h-9 rounded-md border border-border bg-background px-3 text-sm"
          placeholder="namespace"
          value={namespace}
          onChange={(e) => setNamespace(e.target.value)}
          list="ns-list"
        />
        <datalist id="ns-list">
          {namespaces.map((n) => <option key={n} value={n} />)}
        </datalist>
        {isFetching && <Spinner />}
        <span className="ml-auto text-sm text-muted-foreground">{total} resources</span>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Kind</th>
                <th className="px-4 py-2 font-medium">Namespace</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Age</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    <Spinner className="mx-auto" />
                  </td>
                </tr>
              ) : data && data.items.length > 0 ? (
                data.items.map((r) => (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-4 py-2 font-medium">{r.kind}</td>
                    <td className="px-4 py-2 text-muted-foreground">{r.namespace ?? "—"}</td>
                    <td className="px-4 py-2 font-mono text-xs">{r.name}</td>
                    <td className="px-4 py-2">
                      <HealthBadge resource={r} />
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {timeAgo(r.resource_created_at)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No resources match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {total > PAGE && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - PAGE))}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            {offset + 1}–{Math.min(offset + PAGE, total)} of {total}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={offset + PAGE >= total}
            onClick={() => setOffset((o) => o + PAGE)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
