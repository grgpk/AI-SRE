"""Inventory read API: paginated resource listing + dashboard summary."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.db import get_db
from app.models import Cluster, Resource, User
from app.schemas import InventorySummary, ResourcePage

router = APIRouter(prefix="/clusters/{cluster_id}", tags=["inventory"])


async def _owned_cluster(cluster_id: int, user: User, db: AsyncSession) -> Cluster:
    cluster = await db.get(Cluster, cluster_id)
    if cluster is None or cluster.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cluster not found")
    return cluster


@router.get("/inventory", response_model=ResourcePage)
async def list_inventory(
    cluster_id: int,
    kind: str | None = None,
    namespace: str | None = None,
    include_deleted: bool = False,
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _owned_cluster(cluster_id, user, db)

    filters = [Resource.cluster_id == cluster_id]
    if not include_deleted:
        filters.append(Resource.deleted_at.is_(None))
    if kind:
        filters.append(Resource.kind == kind)
    if namespace:
        filters.append(Resource.namespace == namespace)

    total = await db.scalar(select(func.count()).select_from(Resource).where(*filters))
    result = await db.execute(
        select(Resource)
        .where(*filters)
        .order_by(Resource.kind, Resource.namespace, Resource.name)
        .limit(limit)
        .offset(offset)
    )
    items = list(result.scalars().all())
    return ResourcePage(items=items, total=total or 0, limit=limit, offset=offset)


@router.get("/summary", response_model=InventorySummary)
async def inventory_summary(
    cluster_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cluster = await _owned_cluster(cluster_id, user, db)
    live = [Resource.cluster_id == cluster_id, Resource.deleted_at.is_(None)]

    # Counts by kind.
    kind_rows = await db.execute(
        select(Resource.kind, func.count()).where(*live).group_by(Resource.kind)
    )
    counts_by_kind = {kind: n for kind, n in kind_rows.all()}

    namespace_count = await db.scalar(
        select(func.count(func.distinct(Resource.namespace))).where(
            *live, Resource.namespace.is_not(None)
        )
    )

    # Pod health rollup.
    pod_filter = [*live, Resource.kind == "Pod"]
    pod_total = await db.scalar(select(func.count()).select_from(Resource).where(*pod_filter))
    pod_healthy = await db.scalar(
        select(func.count()).select_from(Resource).where(*pod_filter, Resource.healthy.is_(True))
    )
    pod_unhealthy = await db.scalar(
        select(func.count()).select_from(Resource).where(*pod_filter, Resource.healthy.is_(False))
    )

    broken_result = await db.execute(
        select(Resource)
        .where(*pod_filter, Resource.healthy.is_(False))
        .order_by(Resource.namespace, Resource.name)
        .limit(25)
    )
    broken_pods = list(broken_result.scalars().all())

    return InventorySummary(
        cluster_id=cluster_id,
        last_synced_at=cluster.last_synced_at,
        counts_by_kind=counts_by_kind,
        namespace_count=namespace_count or 0,
        node_count=counts_by_kind.get("Node", 0),
        pod_total=pod_total or 0,
        pod_healthy=pod_healthy or 0,
        pod_unhealthy=pod_unhealthy or 0,
        broken_pods=broken_pods,
    )
