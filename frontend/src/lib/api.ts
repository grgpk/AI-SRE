// Thin fetch wrapper. All requests are same-origin (Vite proxies /auth, /clusters
// to the backend) and include the session cookie.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail ?? detail;
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// ---- types ----
export interface User {
  id: number;
  provider: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

export interface Cluster {
  id: number;
  name: string;
  context: string;
  status: string;
  status_message: string | null;
  last_synced_at: string | null;
  created_at: string;
}

export interface Resource {
  id: number;
  uid: string;
  kind: string;
  api_version: string;
  namespace: string | null;
  name: string;
  labels: Record<string, string>;
  status_summary: string | null;
  healthy: boolean | null;
  resource_created_at: string | null;
  last_seen_at: string;
}

export interface ResourcePage {
  items: Resource[];
  total: number;
  limit: number;
  offset: number;
}

export interface InventorySummary {
  cluster_id: number;
  last_synced_at: string | null;
  counts_by_kind: Record<string, number>;
  namespace_count: number;
  node_count: number;
  pod_total: number;
  pod_healthy: number;
  pod_unhealthy: number;
  broken_pods: Resource[];
}

export interface GraphNode {
  id: string;
  kind: string;
  name: string;
  namespace: string | null;
  healthy: boolean | null;
  status_summary: string | null;
}

export type EdgeKind = "owns" | "routes" | "selects" | "uses";

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
}

export interface GraphResponse {
  cluster_id: number;
  namespaces: string[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// ---- endpoints ----
export const api = {
  me: () => request<User>("/auth/me"),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),

  contexts: () => request<{ contexts: string[]; active: string | null }>("/clusters/contexts"),
  listClusters: () => request<Cluster[]>("/clusters"),
  createCluster: (body: { name: string; context: string }) =>
    request<Cluster>("/clusters", { method: "POST", body: JSON.stringify(body) }),
  syncCluster: (id: number) =>
    request<{ enqueued: boolean }>(`/clusters/${id}/sync`, { method: "POST" }),

  summary: (id: number) => request<InventorySummary>(`/clusters/${id}/summary`),
  inventory: (id: number, params: { kind?: string; namespace?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params.kind) q.set("kind", params.kind);
    if (params.namespace) q.set("namespace", params.namespace);
    q.set("limit", String(params.limit ?? 50));
    q.set("offset", String(params.offset ?? 0));
    return request<ResourcePage>(`/clusters/${id}/inventory?${q.toString()}`);
  },
  graph: (id: number, params: { namespace?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.namespace) q.set("namespace", params.namespace);
    const qs = q.toString();
    return request<GraphResponse>(`/clusters/${id}/graph${qs ? `?${qs}` : ""}`);
  },
};
