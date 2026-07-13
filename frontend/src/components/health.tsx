import { Badge } from "@/components/ui/badge";
import type { Resource } from "@/lib/api";

/** Render a resource's health/status as a colored badge. */
export function HealthBadge({ resource }: { resource: Resource }) {
  const label = resource.status_summary ?? "—";
  if (resource.healthy === null) return <Badge>{label}</Badge>;
  return <Badge variant={resource.healthy ? "success" : "danger"}>{label}</Badge>;
}
