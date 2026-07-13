"""ARQ worker settings. Run with:  arq app.worker.settings.WorkerSettings"""
from __future__ import annotations

from arq.connections import RedisSettings
from arq.cron import cron

from app.config import settings
from app.worker.tasks import sync_all_connected, sync_cluster_inventory


class WorkerSettings:
    functions = [sync_cluster_inventory]
    cron_jobs = [
        cron(
            sync_all_connected,
            minute=set(range(0, 60, max(1, settings.sync_interval_minutes))),
            run_at_startup=True,
        )
    ]
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
