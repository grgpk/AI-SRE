"""Infrastructure dependency graph API.

Derives the topology on the fly from the live ``resources`` rows — no extra
tables, no re-collection. The heavy lifting is in ``app.graph.builder``.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.db import get_db
from app.graph.builder import build_graph
from app.models import Cluster, Resource, User
from app.schemas import GraphEdge, GraphNode, GraphResponse

router = APIRouter(prefix="/clusters/{cluster_id}", tags=["graph"])


async def _owned_cluster(cluster_id: int, user: User, db: AsyncSession) -> Cluster:
    cluster = await db.get(Cluster, cluster_id)
    if cluster is None or cluster.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cluster not found")
    return cluster


@router.get("/graph", response_model=GraphResponse)
async def dependency_graph(
    cluster_id: int,
    namespace: str | None = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _owned_cluster(cluster_id, user, db)

    # Namespace list is computed over the whole cluster so the filter dropdown
    # stays stable regardless of which namespace is currently selected.
    ns_rows = await db.execute(
        select(Resource.namespace)
        .where(
            Resource.cluster_id == cluster_id,
            Resource.deleted_at.is_(None),
            Resource.namespace.is_not(None),
        )
        .distinct()
    )
    namespaces = sorted(n for (n,) in ns_rows.all() if n)

    filters = [Resource.cluster_id == cluster_id, Resource.deleted_at.is_(None)]
    if namespace:
        filters.append(Resource.namespace == namespace)

    result = await db.execute(select(Resource).where(*filters))
    resources = list(result.scalars().all())

    graph = build_graph(resources)

    return GraphResponse(
        cluster_id=cluster_id,
        namespaces=namespaces,
        nodes=[GraphNode(**vars(n)) for n in graph.nodes],
        edges=[GraphEdge(**vars(e)) for e in graph.edges],
    )
