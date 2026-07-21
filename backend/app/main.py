"""FastAPI application entrypoint."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

from app.api import auth, clusters, graph, inventory
from app.config import settings
from app.worker.queue import close_queue


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await close_queue()


app = FastAPI(title="AI SRE — MVP API", version="0.1.0", lifespan=lifespan)

# Transient session cookie used only for the OAuth redirect/state handshake.
# The app's own auth session is a separate signed JWT cookie (app.auth.session).
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.session_secret,
    same_site="lax",
    https_only=settings.backend_url.startswith("https"),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(clusters.router)
app.include_router(inventory.router)
app.include_router(graph.router)


@app.get("/healthz", tags=["meta"])
async def healthz():
    return {"status": "ok"}
