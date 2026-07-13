from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Resource(Base):
    """A single Kubernetes object, stored generically.

    Common query fields are normalized into columns; the (trimmed) manifest and
    labels/ownerReferences live in JSONB so any kind fits the same row shape.
    """

    __tablename__ = "resources"
    __table_args__ = (
        UniqueConstraint("cluster_id", "uid", name="uq_resource_cluster_uid"),
        Index("ix_resource_cluster_kind_ns", "cluster_id", "kind", "namespace"),
        Index("ix_resource_cluster_deleted", "cluster_id", "deleted_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    cluster_id: Mapped[int] = mapped_column(
        ForeignKey("clusters.id", ondelete="CASCADE"), index=True
    )
    uid: Mapped[str] = mapped_column(String(64))
    kind: Mapped[str] = mapped_column(String(64))
    api_version: Mapped[str] = mapped_column(String(64))
    namespace: Mapped[str | None] = mapped_column(String(255), nullable=True)  # None = cluster-scoped
    name: Mapped[str] = mapped_column(String(255))

    labels: Mapped[dict] = mapped_column(JSONB, default=dict)
    owner_references: Mapped[list] = mapped_column(JSONB, default=list)
    manifest: Mapped[dict] = mapped_column(JSONB, default=dict)

    # Denormalized health/status summary the dashboard can query cheaply.
    status_summary: Mapped[str | None] = mapped_column(String(64), nullable=True)
    healthy: Mapped[bool | None] = mapped_column(nullable=True)

    resource_created_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    first_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
