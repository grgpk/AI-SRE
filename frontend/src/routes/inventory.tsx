import * as React from "react";
import { Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { HealthBadge } from "@/components/health";
import { useSelectedCluster } from "@/components/cluster-context";
import { timeAgo } from "@/lib/utils";

const PAGE = 50;
// Radix Select reserves "" for the placeholder state, so use a sentinel for "no filter".
const ALL_KINDS = "__all__";

export function InventoryPage() {
  const { clusterId } = useSelectedCluster();
  const [kind, setKind] = React.useState("");
  const [namespace, setNamespace] = React.useState("");
  const [offset, setOffset] = React.useState(0);

  // Reset paging whenever the filters or cluster change.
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
    return Array.from(set).toSorted();
  }, [data]);

  if (clusterId === null)
    return (
      <div className="text-sm text-muted">
        No cluster selected.{" "}
        <Link to="/clusters" className="text-signal hover:underline">
          Connect a cluster →
        </Link>
      </div>
    );

  const kinds = Object.keys(summary.data?.counts_by_kind ?? {}).toSorted();
  const total = data?.total ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          ariaLabel="Filter by kind"
          value={kind === "" ? ALL_KINDS : kind}
          onValueChange={(v) => setKind(v === ALL_KINDS ? "" : v)}
          options={[{ value: ALL_KINDS, label: "All kinds" }, ...kinds.map((k) => ({ value: k, label: k }))]}
          className="min-w-[150px]"
        />
        <div className="w-56">
          <Input
            icon={<Search className="h-3.5 w-3.5" />}
            placeholder="Filter by namespace"
            value={namespace}
            onChange={(e) => setNamespace(e.target.value)}
            list="ns-list"
            aria-label="Filter by namespace"
          />
          <datalist id="ns-list">
            {namespaces.map((n) => <option key={n} value={n} />)}
          </datalist>
        </div>
        {isFetching ? <Spinner className="text-signal" /> : null}
        <span className="ml-auto font-mono text-xs text-dim">
          {total} resource{total === 1 ? "" : "s"}
        </span>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline">
                {["Kind", "Namespace", "Name", "Status", "Age"].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-left eyebrow font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center">
                    <Spinner className="mx-auto text-signal" />
                  </td>
                </tr>
              ) : data && data.items.length > 0 ? (
                data.items.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-hairline transition-colors last:border-0 hover:bg-elevated/50 hover:shadow-[inset_2px_0_0_var(--signal)]"
                  >
                    <td className="px-4 py-2.5 font-medium">{r.kind}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted">
                      {r.namespace ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.name}</td>
                    <td className="px-4 py-2.5">
                      <HealthBadge resource={r} />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-dim">
                      {timeAgo(r.resource_created_at)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center text-sm text-muted">
                    No resources match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {total > PAGE ? (
        <div className="flex items-center justify-end gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - PAGE))}
          >
            Previous
          </Button>
          <span className="font-mono text-xs text-dim">
            {offset + 1}–{Math.min(offset + PAGE, total)} / {total}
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
      ) : null}
    </div>
  );
}
