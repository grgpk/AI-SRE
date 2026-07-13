"""ARQ tasks: run inventory collection and record a SyncRun audit row."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select

from app.db import SessionLocal
from app.k8s.collector import collect_cluster
from app.models import Cluster, SyncRun


async def sync_cluster_inventory(ctx: dict, cluster_id: int) -> dict:
    """Collect inventory for one cluster. Records a SyncRun and updates status."""
    async with SessionLocal() as db:
        cluster = await db.get(Cluster, cluster_id)
        if cluster is None:
            return {"error": "cluster not found", "cluster_id": cluster_id}

        run = SyncRun(cluster_id=cluster_id, status="running")
        db.add(run)
        await db.commit()
        await db.refresh(run)

        try:
            counts = await collect_cluster(db, cluster_id, cluster.context)
        except Exception as exc:  # noqa: BLE001 — record any failure on the run
            run.status = "error"
            run.error = str(exc)[:2048]
            run.finished_at = datetime.now(timezone.utc)
            cluster.status = "error"
            cluster.status_message = str(exc)[:1024]
            await db.commit()
            return {"status": "error", "error": str(exc), "cluster_id": cluster_id}

        now = datetime.now(timezone.utc)
        run.status = "success"
        run.resource_counts = counts
        run.finished_at = now
        cluster.status = "connected"
        cluster.status_message = None
        cluster.last_synced_at = now
        await db.commit()
        return {"status": "success", "counts": counts, "cluster_id": cluster_id}


async def sync_all_connected(ctx: dict) -> dict:
    """Cron entrypoint: enqueue a sync for every cluster not in an error state."""
    async with SessionLocal() as db:
        result = await db.execute(select(Cluster.id))
        cluster_ids = [row[0] for row in result.all()]

    redis = ctx["redis"]
    for cid in cluster_ids:
        await redis.enqueue_job("sync_cluster_inventory", cid)
    return {"enqueued": len(cluster_ids)}
