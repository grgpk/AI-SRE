import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/ui/status-dot";
import type { Resource } from "@/lib/api";

/** Render a resource's health/status as a dotted badge. */
export function HealthBadge({ resource }: { resource: Resource }) {
  const label = resource.status_summary ?? "—";
  if (resource.healthy === null)
    return (
      <Badge>
        <StatusDot tone="dim" />
        {label}
      </Badge>
    );
  const healthy = resource.healthy;
  return (
    <Badge variant={healthy ? "ok" : "crit"}>
      <StatusDot tone={healthy ? "ok" : "crit"} pulse={!healthy} />
      {label}
    </Badge>
  );
}
