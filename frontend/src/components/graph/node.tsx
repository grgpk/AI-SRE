import { memo } from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import {
  Boxes,
  Box,
  Database,
  FileCog,
  KeyRound,
  Layers,
  Network,
  Repeat,
  Route,
  Timer,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface GraphNodeData {
  kind: string;
  name: string;
  namespace: string | null;
  healthy: boolean | null;
  status_summary: string | null;
  dimmed?: boolean;
}

const KIND_ICON: Record<string, LucideIcon> = {
  Deployment: Layers,
  ReplicaSet: Repeat,
  StatefulSet: Database,
  DaemonSet: Workflow,
  Pod: Box,
  Job: Timer,
  CronJob: Timer,
  Service: Network,
  Ingress: Route,
  ConfigMap: FileCog,
  Secret: KeyRound,
  PersistentVolumeClaim: Boxes,
};

/** Health drives the accent: red when unhealthy, green when healthy, neutral otherwise. */
function tone(healthy: boolean | null): "ok" | "crit" | "dim" {
  if (healthy === true) return "ok";
  if (healthy === false) return "crit";
  return "dim";
}

const ACCENT = {
  ok: "var(--ok)",
  crit: "var(--crit)",
  dim: "var(--dim)",
} as const;

export const GraphResourceNode = memo(function GraphResourceNode({
  data,
  selected,
}: NodeProps<GraphNodeData>) {
  const Icon = KIND_ICON[data.kind] ?? Box;
  const t = tone(data.healthy);
  const accent = ACCENT[t];

  return (
    <div
      className={cn(
        "group relative flex w-[190px] items-center gap-2.5 rounded-lg border bg-panel px-3 py-2 shadow-[var(--panel-shadow)] transition-all",
        selected ? "border-signal ring-1 ring-signal/40" : "border-hairline",
        data.dimmed && !selected ? "opacity-30" : "opacity-100",
      )}
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-1.5 !w-1.5 !border-0 !bg-dim"
      />
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
        style={{ background: `color-mix(in oklab, ${accent} 14%, transparent)` }}
      >
        <Icon className="h-3.5 w-3.5" style={{ color: accent }} />
      </span>
      <div className="min-w-0 leading-tight">
        <div className="eyebrow truncate">{data.kind}</div>
        <div className="truncate font-mono text-[11px] text-foreground" title={data.name}>
          {data.name}
        </div>
      </div>
      {t === "crit" ? (
        <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-crit shadow-[0_0_6px_var(--crit)]" />
      ) : null}
      <Handle
        type="source"
        position={Position.Right}
        className="!h-1.5 !w-1.5 !border-0 !bg-dim"
      />
    </div>
  );
});
