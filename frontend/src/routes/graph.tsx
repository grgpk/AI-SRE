import * as React from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlowProvider,
  type Edge,
  type Node,
} from "reactflow";
import "reactflow/dist/style.css";
import { X } from "lucide-react";
import { api, type EdgeKind, type GraphNode } from "@/lib/api";
import { Spinner } from "@/components/ui/spinner";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { StatusDot } from "@/components/ui/status-dot";
import { useSelectedCluster } from "@/components/cluster-context";
import { GraphResourceNode, type GraphNodeData } from "@/components/graph/node";
import { layoutGraph } from "@/components/graph/layout";

const ALL_NS = "__all__";

const nodeTypes = { resource: GraphResourceNode };

// Each relationship kind gets a distinct colour + label. Keys match the backend.
const EDGE_STYLE: Record<EdgeKind, { color: string; label: string; dashed?: boolean }> = {
  routes: { color: "var(--signal)", label: "routes → Service" },
  selects: { color: "var(--ok)", label: "selects → Pod" },
  owns: { color: "var(--dim)", label: "owns" },
  uses: { color: "var(--warn)", label: "uses config", dashed: true },
};

function toFlowEdge(
  e: { id: string; source: string; target: string; kind: EdgeKind },
  highlight: "on" | "off" | "none",
): Edge {
  const s = EDGE_STYLE[e.kind];
  const active = highlight !== "off";
  return {
    id: e.id,
    source: e.source,
    target: e.target,
    type: "smoothstep",
    animated: highlight === "on" && (e.kind === "routes" || e.kind === "selects"),
    style: {
      stroke: s.color,
      strokeWidth: highlight === "on" ? 2 : 1.5,
      strokeDasharray: s.dashed ? "5 4" : undefined,
      opacity: active ? 1 : 0.12,
    },
    markerEnd: { type: MarkerType.ArrowClosed, color: s.color, width: 14, height: 14 },
  };
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {(Object.keys(EDGE_STYLE) as EdgeKind[]).map((k) => (
        <span key={k} className="flex items-center gap-1.5 text-xs text-muted">
          <span
            className="inline-block h-0.5 w-5 rounded"
            style={{
              background: EDGE_STYLE[k].color,
              backgroundImage: EDGE_STYLE[k].dashed
                ? `repeating-linear-gradient(90deg, ${EDGE_STYLE[k].color} 0 4px, transparent 4px 7px)`
                : undefined,
            }}
          />
          {EDGE_STYLE[k].label}
        </span>
      ))}
    </div>
  );
}

function DetailsDrawer({
  node,
  incoming,
  outgoing,
  onClose,
}: {
  node: GraphNode;
  incoming: { kind: EdgeKind; other: GraphNode }[];
  outgoing: { kind: EdgeKind; other: GraphNode }[];
  onClose: () => void;
}) {
  const tone = node.healthy === true ? "ok" : node.healthy === false ? "crit" : "dim";
  return (
    <Card className="absolute right-4 top-4 z-10 flex max-h-[calc(100%-2rem)] w-72 flex-col overflow-hidden p-0">
      <div className="flex items-start justify-between gap-2 border-b border-hairline px-4 py-3">
        <div className="min-w-0">
          <div className="eyebrow">{node.kind}</div>
          <div className="truncate font-mono text-sm text-foreground" title={node.name}>
            {node.name}
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close details"
          className="rounded p-1 text-dim transition-colors hover:bg-elevated hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-col gap-3 overflow-y-auto px-4 py-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-dim">Namespace</span>
          <span className="font-mono text-xs text-muted">{node.namespace ?? "—"}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-dim">Status</span>
          <span className="flex items-center gap-1.5 font-mono text-xs">
            <StatusDot tone={tone} pulse={tone === "crit"} />
            {node.status_summary ?? "—"}
          </span>
        </div>
        <ConnList title="Depends on" items={outgoing} />
        <ConnList title="Used by" items={incoming} />
      </div>
    </Card>
  );
}

function ConnList({
  title,
  items,
}: {
  title: string;
  items: { kind: EdgeKind; other: GraphNode }[];
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="eyebrow mb-1.5">
        {title} ({items.length})
      </div>
      <div className="flex flex-col gap-1">
        {items.map(({ kind, other }) => (
          <div key={other.id + kind} className="flex items-center gap-2 text-xs">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: EDGE_STYLE[kind].color }}
            />
            <span className="text-dim">{other.kind}</span>
            <span className="truncate font-mono text-muted" title={other.name}>
              {other.name}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function GraphCanvas({ clusterId }: { clusterId: number }) {
  const [namespace, setNamespace] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => setSelectedId(null), [namespace, clusterId]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["graph", clusterId, namespace],
    queryFn: () => api.graph(clusterId, { namespace }),
  });

  const nodeById = React.useMemo(
    () => new Map((data?.nodes ?? []).map((n) => [n.id, n])),
    [data],
  );

  // Layout is expensive-ish and depends only on the raw graph, so memoize it
  // separately from selection-driven styling.
  const laidOut = React.useMemo<Node<GraphNodeData>[]>(() => {
    if (!data) return [];
    const nodes: Node<GraphNodeData>[] = data.nodes.map((n) => ({
      id: n.id,
      type: "resource",
      position: { x: 0, y: 0 },
      data: {
        kind: n.kind,
        name: n.name,
        namespace: n.namespace,
        healthy: n.healthy,
        status_summary: n.status_summary,
      },
    }));
    return layoutGraph(nodes, data.edges as unknown as Edge[]);
  }, [data]);

  // Neighbours of the selected node, for focus highlighting.
  const neighbours = React.useMemo(() => {
    if (!selectedId || !data) return null;
    const set = new Set<string>([selectedId]);
    for (const e of data.edges) {
      if (e.source === selectedId) set.add(e.target);
      if (e.target === selectedId) set.add(e.source);
    }
    return set;
  }, [selectedId, data]);

  const nodes = React.useMemo<Node<GraphNodeData>[]>(
    () =>
      laidOut.map((n) => ({
        ...n,
        selected: n.id === selectedId,
        data: { ...n.data, dimmed: neighbours ? !neighbours.has(n.id) : false },
      })),
    [laidOut, selectedId, neighbours],
  );

  const edges = React.useMemo<Edge[]>(() => {
    if (!data) return [];
    return data.edges.map((e) => {
      const highlight = !selectedId
        ? "none"
        : e.source === selectedId || e.target === selectedId
          ? "on"
          : "off";
      return toFlowEdge(e, highlight);
    });
  }, [data, selectedId]);

  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null;
  const connections = React.useMemo(() => {
    if (!selectedId || !data) return { incoming: [], outgoing: [] };
    const incoming: { kind: EdgeKind; other: GraphNode }[] = [];
    const outgoing: { kind: EdgeKind; other: GraphNode }[] = [];
    for (const e of data.edges) {
      if (e.source === selectedId) {
        const other = nodeById.get(e.target);
        if (other) outgoing.push({ kind: e.kind, other });
      } else if (e.target === selectedId) {
        const other = nodeById.get(e.source);
        if (other) incoming.push({ kind: e.kind, other });
      }
    }
    return { incoming, outgoing };
  }, [selectedId, data, nodeById]);

  const namespaces = data?.namespaces ?? [];

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <Select
          ariaLabel="Filter by namespace"
          value={namespace === "" ? ALL_NS : namespace}
          onValueChange={(v) => setNamespace(v === ALL_NS ? "" : v)}
          options={[
            { value: ALL_NS, label: "All namespaces" },
            ...namespaces.map((n) => ({ value: n, label: n })),
          ]}
          className="min-w-[190px]"
        />
        <Legend />
        <span className="ml-auto font-mono text-xs text-dim">
          {data ? `${data.nodes.length} nodes · ${data.edges.length} edges` : ""}
        </span>
      </div>

      <Card className="relative min-h-0 flex-1 overflow-hidden p-0">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Spinner className="h-6 w-6 text-signal" />
          </div>
        ) : isError ? (
          <div className="flex h-full items-center justify-center text-sm text-crit">
            Failed to load the graph.
          </div>
        ) : data && data.nodes.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-sm text-muted">
            <span>No topology to show.</span>
            <span className="text-xs text-dim">Sync the cluster to populate resources.</span>
          </div>
        ) : (
          <>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable
              minZoom={0.2}
              maxZoom={1.75}
              fitView
              proOptions={{ hideAttribution: true }}
              onNodeClick={(_, n) => setSelectedId(n.id)}
              onPaneClick={() => setSelectedId(null)}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--hairline)" />
              <Controls showInteractive={false} className="!border-hairline" />
            </ReactFlow>
            {selectedNode ? (
              <DetailsDrawer
                node={selectedNode}
                incoming={connections.incoming}
                outgoing={connections.outgoing}
                onClose={() => setSelectedId(null)}
              />
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}

export function GraphPage() {
  const { clusterId } = useSelectedCluster();

  if (clusterId === null)
    return (
      <div className="text-sm text-muted">
        No cluster selected.{" "}
        <Link to="/clusters" className="text-signal hover:underline">
          Connect a cluster →
        </Link>
      </div>
    );

  return (
    <ReactFlowProvider>
      <GraphCanvas clusterId={clusterId} />
    </ReactFlowProvider>
  );
}
