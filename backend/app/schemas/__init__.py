from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider: str
    email: str | None
    display_name: str | None
    avatar_url: str | None


class ClusterCreate(BaseModel):
    name: str
    context: str  # kubeconfig context name, or "in-cluster"


class ClusterOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    context: str
    status: str
    status_message: str | None
    last_synced_at: datetime | None
    created_at: datetime


class SyncRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    started_at: datetime
    finished_at: datetime | None
    resource_counts: dict
    error: str | None


class ResourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    uid: str
    kind: str
    api_version: str
    namespace: str | None
    name: str
    labels: dict
    status_summary: str | None
    healthy: bool | None
    resource_created_at: datetime | None
    last_seen_at: datetime


class ResourcePage(BaseModel):
    items: list[ResourceOut]
    total: int
    limit: int
    offset: int


class InventorySummary(BaseModel):
    cluster_id: int
    last_synced_at: datetime | None
    counts_by_kind: dict[str, int]
    namespace_count: int
    node_count: int
    pod_total: int
    pod_healthy: int
    pod_unhealthy: int
    broken_pods: list[ResourceOut]


class GraphNode(BaseModel):
    id: str
    kind: str
    name: str
    namespace: str | None
    healthy: bool | None
    status_summary: str | None


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    kind: str  # owns | routes | selects | uses


class GraphResponse(BaseModel):
    cluster_id: int
    namespaces: list[str]  # all namespaces present, for the filter dropdown
    nodes: list[GraphNode]
    edges: list[GraphEdge]
