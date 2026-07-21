"""Collect a cluster's inventory and upsert it into the ``resources`` table.

Design:
- One generic collection loop over a spec table of (kind, api, list method).
- Objects are fetched as raw JSON (``_preload_content=False``) so the full
  manifest is preserved without depending on typed models.
- Rows are upserted by (cluster_id, uid); rows whose uid is absent from the run
  are soft-deleted (``deleted_at`` set). Previously-deleted rows that reappear are
  revived.
- Secrets are captured as metadata only — values are stripped before storage.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone

from kubernetes_asyncio import client
from kubernetes_asyncio.client import ApiClient
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.k8s.client import k8s_client
from app.models import Resource


@dataclass(frozen=True)
class KindSpec:
    kind: str
    api_version: str
    api_attr: str  # attribute name of the Api class instance in a lookup dict
    list_method: str
    namespaced: bool


# The core resource kinds from the product plan.
KIND_SPECS: list[KindSpec] = [
    KindSpec("Node", "v1", "core", "list_node", False),
    KindSpec("Namespace", "v1", "core", "list_namespace", False),
    KindSpec("Pod", "v1", "core", "list_pod_for_all_namespaces", True),
    KindSpec("Service", "v1", "core", "list_service_for_all_namespaces", True),
    KindSpec("ConfigMap", "v1", "core", "list_config_map_for_all_namespaces", True),
    KindSpec("Secret", "v1", "core", "list_secret_for_all_namespaces", True),
    KindSpec(
        "PersistentVolumeClaim",
        "v1",
        "core",
        "list_persistent_volume_claim_for_all_namespaces",
        True,
    ),
    KindSpec("Deployment", "apps/v1", "apps", "list_deployment_for_all_namespaces", True),
    KindSpec("ReplicaSet", "apps/v1", "apps", "list_replica_set_for_all_namespaces", True),
    KindSpec("DaemonSet", "apps/v1", "apps", "list_daemon_set_for_all_namespaces", True),
    KindSpec("StatefulSet", "apps/v1", "apps", "list_stateful_set_for_all_namespaces", True),
    KindSpec("Job", "batch/v1", "batch", "list_job_for_all_namespaces", True),
    KindSpec("CronJob", "batch/v1", "batch", "list_cron_job_for_all_namespaces", True),
    KindSpec("Ingress", "networking.k8s.io/v1", "net", "list_ingress_for_all_namespaces", True),
    KindSpec(
        "NetworkPolicy",
        "networking.k8s.io/v1",
        "net",
        "list_network_policy_for_all_namespaces",
        True,
    ),
]


def _apis(api: ApiClient) -> dict:
    return {
        "core": client.CoreV1Api(api),
        "apps": client.AppsV1Api(api),
        "batch": client.BatchV1Api(api),
        "net": client.NetworkingV1Api(api),
    }


async def _list_raw(api_obj, method: str) -> list[dict]:
    resp = await getattr(api_obj, method)(_preload_content=False)
    body = await resp.read()
    data = json.loads(body)
    return data.get("items", [])


def _sanitize_manifest(spec: KindSpec, obj: dict) -> dict:
    """Trim noisy/sensitive fields before persisting."""
    meta = obj.get("metadata", {})
    meta.pop("managedFields", None)
    if spec.kind == "Secret":
        # Never persist secret values — metadata only.
        obj.pop("data", None)
        obj.pop("stringData", None)
    return obj


def _parse_ts(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _pod_health(status: dict) -> tuple[str, bool]:
    phase = status.get("phase", "Unknown")
    if phase == "Succeeded":
        return "Completed", True
    # Surface a waiting reason (e.g. CreateContainerConfigError, CrashLoopBackOff).
    for cs in status.get("containerStatuses", []) or []:
        waiting = (cs.get("state") or {}).get("waiting")
        if waiting and waiting.get("reason"):
            return waiting["reason"], False
    if phase == "Running":
        statuses = status.get("containerStatuses") or []
        all_ready = bool(statuses) and all(cs.get("ready") for cs in statuses)
        return ("Running", True) if all_ready else ("NotReady", False)
    if phase == "Pending":
        return "Pending", False
    return phase, False


def _workload_health(obj: dict) -> tuple[str, bool]:
    spec = obj.get("spec", {})
    status = obj.get("status", {})
    desired = spec.get("replicas", 1)
    ready = status.get("readyReplicas", 0) or 0
    return f"{ready}/{desired} ready", ready >= desired


def _daemonset_health(obj: dict) -> tuple[str, bool]:
    status = obj.get("status", {})
    desired = status.get("desiredNumberScheduled", 0) or 0
    ready = status.get("numberReady", 0) or 0
    return f"{ready}/{desired} ready", ready >= desired


def _derive_health(spec: KindSpec, obj: dict) -> tuple[str | None, bool | None]:
    if spec.kind == "Pod":
        return _pod_health(obj.get("status", {}))
    if spec.kind in ("Deployment", "StatefulSet", "ReplicaSet"):
        return _workload_health(obj)
    if spec.kind == "DaemonSet":
        return _daemonset_health(obj)
    return None, None


def _normalize(cluster_id: int, spec: KindSpec, obj: dict, now: datetime) -> dict | None:
    meta = obj.get("metadata", {})
    uid = meta.get("uid")
    if not uid:
        return None
    obj = _sanitize_manifest(spec, obj)
    status_summary, healthy = _derive_health(spec, obj)
    return {
        "cluster_id": cluster_id,
        "uid": uid,
        "kind": spec.kind,
        "api_version": spec.api_version,
        "namespace": meta.get("namespace"),
        "name": meta.get("name", ""),
        "labels": meta.get("labels") or {},
        "owner_references": meta.get("ownerReferences") or [],
        "manifest": obj,
        "status_summary": status_summary,
        "healthy": healthy,
        "resource_created_at": _parse_ts(meta.get("creationTimestamp")),
        "last_seen_at": now,
        "deleted_at": None,
    }


async def collect_cluster(db: AsyncSession, cluster_id: int, context: str) -> dict[str, int]:
    """Collect all kinds for the cluster, upsert rows, soft-delete the absent.

    Returns per-kind counts of live resources observed in this run.
    """
    now = datetime.now(timezone.utc)
    counts: dict[str, int] = {}
    seen_uids: set[str] = set()

    async with k8s_client(context) as api:
        apis = _apis(api)
        for spec in KIND_SPECS:
            items = await _list_raw(apis[spec.api_attr], spec.list_method)
            rows = [
                r for r in (_normalize(cluster_id, spec, o, now) for o in items) if r
            ]
            counts[spec.kind] = len(rows)
            for r in rows:
                seen_uids.add(r["uid"])
            if rows:
                await _upsert(db, rows, now)

    await _soft_delete_absent(db, cluster_id, seen_uids, now)
    await db.commit()
    return counts


async def _upsert(db: AsyncSession, rows: list[dict], now: datetime) -> None:
    stmt = pg_insert(Resource).values(rows)
    stmt = stmt.on_conflict_do_update(
        constraint="uq_resource_cluster_uid",
        set_={
            "kind": stmt.excluded.kind,
            "api_version": stmt.excluded.api_version,
            "namespace": stmt.excluded.namespace,
            "name": stmt.excluded.name,
            "labels": stmt.excluded.labels,
            "owner_references": stmt.excluded.owner_references,
            "manifest": stmt.excluded.manifest,
            "status_summary": stmt.excluded.status_summary,
            "healthy": stmt.excluded.healthy,
            "resource_created_at": stmt.excluded.resource_created_at,
            "last_seen_at": now,
            "deleted_at": None,  # revive if it had been soft-deleted
        },
    )
    await db.execute(stmt)


async def _soft_delete_absent(
    db: AsyncSession, cluster_id: int, seen_uids: set[str], now: datetime
) -> None:
    """Mark rows not seen this run as deleted (skip already-deleted ones)."""
    result = await db.execute(
        select(Resource.id, Resource.uid).where(
            Resource.cluster_id == cluster_id, Resource.deleted_at.is_(None)
        )
    )
    stale_ids = [rid for rid, uid in result.all() if uid not in seen_uids]
    if stale_ids:
        await db.execute(
            update(Resource).where(Resource.id.in_(stale_ids)).values(deleted_at=now)
        )
