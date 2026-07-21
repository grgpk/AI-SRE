"""Build an infrastructure dependency graph from collected resources.

Pure, dependency-free: takes the live ``Resource`` rows for a cluster and derives
the relationships between them. Nothing here touches the database or Kubernetes —
every edge is inferred from data the collector already persisted (owner
references, label selectors, and the trimmed manifest).

Edge kinds:
- ``owns``    ownerReferences chain (Deployment → ReplicaSet → Pod, CronJob → Job, …)
- ``routes``  Ingress → Service (from the ingress backend rules)
- ``selects`` Service → Pod (Service.spec.selector ⊆ Pod.metadata.labels)
- ``uses``    Pod → ConfigMap / Secret / PersistentVolumeClaim (volumes + env refs)
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Protocol


class _ResourceLike(Protocol):
    uid: str
    kind: str
    api_version: str
    namespace: str | None
    name: str
    labels: dict
    owner_references: list
    manifest: dict
    status_summary: str | None
    healthy: bool | None


@dataclass
class Node:
    id: str  # the resource uid
    kind: str
    name: str
    namespace: str | None
    healthy: bool | None
    status_summary: str | None


@dataclass
class Edge:
    id: str
    source: str
    target: str
    kind: str  # owns | routes | selects | uses


@dataclass
class Graph:
    nodes: list[Node] = field(default_factory=list)
    edges: list[Edge] = field(default_factory=list)


# Kinds that appear in the topology. Everything the collector stores is a
# candidate node; other kinds (Node, Namespace) are context, not topology.
_GRAPH_KINDS = {
    "Deployment", "ReplicaSet", "DaemonSet", "StatefulSet", "Pod",
    "Job", "CronJob", "Service", "Ingress",
    "ConfigMap", "Secret", "PersistentVolumeClaim",
}


def _pod_spec(manifest: dict) -> dict:
    return (manifest or {}).get("spec", {}) or {}


def _all_containers(spec: dict) -> Iterable[dict]:
    yield from spec.get("initContainers", []) or []
    yield from spec.get("containers", []) or []


def _config_refs(spec: dict) -> tuple[set[str], set[str]]:
    """Return (configMap names, secret names) referenced by a pod spec."""
    config_maps: set[str] = set()
    secrets: set[str] = set()

    for vol in spec.get("volumes", []) or []:
        if (cm := vol.get("configMap")) and cm.get("name"):
            config_maps.add(cm["name"])
        if (sec := vol.get("secret")) and sec.get("secretName"):
            secrets.add(sec["secretName"])
        for src in (vol.get("projected", {}) or {}).get("sources", []) or []:
            if (cm := src.get("configMap")) and cm.get("name"):
                config_maps.add(cm["name"])
            if (sec := src.get("secret")) and sec.get("name"):
                secrets.add(sec["name"])

    for c in _all_containers(spec):
        for ef in c.get("envFrom", []) or []:
            if (cm := ef.get("configMapRef")) and cm.get("name"):
                config_maps.add(cm["name"])
            if (sec := ef.get("secretRef")) and sec.get("name"):
                secrets.add(sec["name"])
        for env in c.get("env", []) or []:
            vf = env.get("valueFrom") or {}
            if (cm := vf.get("configMapKeyRef")) and cm.get("name"):
                config_maps.add(cm["name"])
            if (sec := vf.get("secretKeyRef")) and sec.get("name"):
                secrets.add(sec["name"])

    return config_maps, secrets


def _pvc_refs(spec: dict) -> set[str]:
    claims: set[str] = set()
    for vol in spec.get("volumes", []) or []:
        if (pvc := vol.get("persistentVolumeClaim")) and pvc.get("claimName"):
            claims.add(pvc["claimName"])
    return claims


def _ingress_service_names(manifest: dict) -> set[str]:
    """Service names referenced by an Ingress' backends (networking.k8s.io/v1)."""
    spec = (manifest or {}).get("spec", {}) or {}
    names: set[str] = set()

    default = (spec.get("defaultBackend") or {}).get("service") or {}
    if default.get("name"):
        names.add(default["name"])

    for rule in spec.get("rules", []) or []:
        for path in ((rule.get("http") or {}).get("paths") or []):
            svc = (path.get("backend") or {}).get("service") or {}
            if svc.get("name"):
                names.add(svc["name"])
    return names


def _selector_matches(selector: dict, labels: dict) -> bool:
    """A Service selector matches a pod iff every selector pair is present."""
    return bool(selector) and all(labels.get(k) == v for k, v in selector.items())


def build_graph(resources: Iterable[_ResourceLike]) -> Graph:
    resources = [r for r in resources if r.kind in _GRAPH_KINDS]

    by_uid: dict[str, _ResourceLike] = {r.uid: r for r in resources}
    # (namespace, kind, name) -> resource, for label/name based lookups.
    by_ident: dict[tuple[str | None, str, str], _ResourceLike] = {
        (r.namespace, r.kind, r.name): r for r in resources
    }
    # Pods grouped by namespace, for Service selector matching.
    pods_by_ns: dict[str | None, list[_ResourceLike]] = {}
    for r in resources:
        if r.kind == "Pod":
            pods_by_ns.setdefault(r.namespace, []).append(r)

    edges: list[Edge] = []
    seen_edges: set[tuple[str, str, str]] = set()

    def add_edge(source: str, target: str, kind: str) -> None:
        key = (source, target, kind)
        if source == target or key in seen_edges:
            return
        seen_edges.add(key)
        edges.append(Edge(id=f"{kind}:{source}->{target}", source=source, target=target, kind=kind))

    def lookup(ns: str | None, kind: str, name: str) -> _ResourceLike | None:
        return by_ident.get((ns, kind, name))

    for r in resources:
        # 1. Ownership: parent owns child.
        for ref in r.owner_references or []:
            owner = by_uid.get(ref.get("uid"))
            if owner is not None:
                add_edge(owner.uid, r.uid, "owns")

        # 2. Ingress → Service.
        if r.kind == "Ingress":
            for svc_name in _ingress_service_names(r.manifest):
                svc = lookup(r.namespace, "Service", svc_name)
                if svc is not None:
                    add_edge(r.uid, svc.uid, "routes")

        # 3. Service → Pod (label selector).
        if r.kind == "Service":
            selector = ((r.manifest or {}).get("spec", {}) or {}).get("selector") or {}
            if selector:
                for pod in pods_by_ns.get(r.namespace, []):
                    if _selector_matches(selector, pod.labels or {}):
                        add_edge(r.uid, pod.uid, "selects")

        # 4. Pod → ConfigMap / Secret / PVC.
        if r.kind == "Pod":
            spec = _pod_spec(r.manifest)
            config_maps, secrets = _config_refs(spec)
            for name in config_maps:
                if (cm := lookup(r.namespace, "ConfigMap", name)) is not None:
                    add_edge(r.uid, cm.uid, "uses")
            for name in secrets:
                if (sec := lookup(r.namespace, "Secret", name)) is not None:
                    add_edge(r.uid, sec.uid, "uses")
            for name in _pvc_refs(spec):
                if (pvc := lookup(r.namespace, "PersistentVolumeClaim", name)) is not None:
                    add_edge(r.uid, pvc.uid, "uses")

    # Prune scaled-down ReplicaSets (old rollout revisions) that own no live pod —
    # they add noise without changing the visible topology.
    rs_with_pods = {
        e.source for e in edges if e.kind == "owns" and by_uid.get(e.target) and by_uid[e.target].kind == "Pod"
    }
    pruned = {
        r.uid for r in resources
        if r.kind == "ReplicaSet" and r.uid not in rs_with_pods
    }
    if pruned:
        by_uid = {uid: r for uid, r in by_uid.items() if uid not in pruned}
        edges = [e for e in edges if e.source not in pruned and e.target not in pruned]

    nodes = [
        Node(
            id=r.uid,
            kind=r.kind,
            name=r.name,
            namespace=r.namespace,
            healthy=r.healthy,
            status_summary=r.status_summary,
        )
        for r in by_uid.values()
    ]
    return Graph(nodes=nodes, edges=edges)
