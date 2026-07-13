"""Build a kubernetes_asyncio ApiClient from a kubeconfig context or in-cluster.

Usage:
    async with k8s_client(context="kind-ai-sre") as api:
        v1 = client.CoreV1Api(api)
"""
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from kubernetes_asyncio import client, config
from kubernetes_asyncio.client import ApiClient

from app.config import settings

IN_CLUSTER = "in-cluster"


@asynccontextmanager
async def k8s_client(context: str) -> AsyncIterator[ApiClient]:
    """Yield a configured ApiClient and guarantee it is closed."""
    if context == IN_CLUSTER:
        config.load_incluster_config()
        api = ApiClient()
    else:
        # Load kubeconfig (incl. CA cert) into a Configuration BEFORE building the
        # ApiClient — the client constructs its TLS-configured HTTP pool eagerly.
        cfg = client.Configuration()
        await config.load_kube_config(
            config_file=settings.kubeconfig_path or None,
            context=context or None,
            client_configuration=cfg,
        )
        api = ApiClient(configuration=cfg)
    try:
        yield api
    finally:
        await api.close()


async def list_contexts() -> tuple[list[str], str | None]:
    """Return (context_names, active_context) from the local kubeconfig."""
    contexts, active = await config.list_kube_config_contexts(
        config_file=settings.kubeconfig_path or None
    )
    names = [c["name"] for c in contexts]
    active_name = active["name"] if active else None
    return names, active_name
