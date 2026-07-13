"""Cluster management: connect clusters, list them, trigger inventory sync."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.db import get_db
from app.k8s.client import list_contexts
from app.models import Cluster, SyncRun, User
from app.schemas import ClusterCreate, ClusterOut, SyncRunOut
from app.worker.queue import get_queue

router = APIRouter(prefix="/clusters", tags=["clusters"])


async def _owned_cluster(cluster_id: int, user: User, db: AsyncSession) -> Cluster:
    cluster = await db.get(Cluster, cluster_id)
    if cluster is None or cluster.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cluster not found")
    return cluster


@router.get("/contexts")
async def kube_contexts(user: User = Depends(get_current_user)):
    """List kubeconfig contexts available on the server (local dev convenience)."""
    try:
        names, active = await list_contexts()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Cannot read kubeconfig: {exc}")
    return {"contexts": names, "active": active}


@router.get("", response_model=list[ClusterOut])
async def list_clusters(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Cluster).where(Cluster.owner_id == user.id).order_by(Cluster.created_at)
    )
    return list(result.scalars().all())


@router.post("", response_model=ClusterOut, status_code=status.HTTP_201_CREATED)
async def create_cluster(
    payload: ClusterCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cluster = Cluster(owner_id=user.id, name=payload.name, context=payload.context)
    db.add(cluster)
    await db.commit()
    await db.refresh(cluster)
    # Kick off the first sync immediately.
    queue = await get_queue()
    await queue.enqueue_job("sync_cluster_inventory", cluster.id)
    return cluster


@router.get("/{cluster_id}", response_model=ClusterOut)
async def get_cluster(
    cluster_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _owned_cluster(cluster_id, user, db)


@router.post("/{cluster_id}/sync", status_code=status.HTTP_202_ACCEPTED)
async def trigger_sync(
    cluster_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cluster = await _owned_cluster(cluster_id, user, db)
    queue = await get_queue()
    job = await queue.enqueue_job("sync_cluster_inventory", cluster.id)
    return {"enqueued": True, "job_id": job.job_id if job else None}


@router.get("/{cluster_id}/syncs", response_model=list[SyncRunOut])
async def list_syncs(
    cluster_id: int,
    limit: int = 10,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _owned_cluster(cluster_id, user, db)
    result = await db.execute(
        select(SyncRun)
        .where(SyncRun.cluster_id == cluster_id)
        .order_by(SyncRun.started_at.desc())
        .limit(min(limit, 50))
    )
    return list(result.scalars().all())
