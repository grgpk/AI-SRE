# AI SRE — Month 1 MVP

An AI Site Reliability Engineer. **Month 1** delivers the foundation: GitHub
authentication, Kubernetes cluster connection, full inventory discovery, and a
React dashboard to browse it. (AI agents, docs generation, incident investigation,
security & cost analysis land in Months 2–6 — see
[`AI_Infrastructure_Engineer_Complete_Product_Plan_React-2.md`](AI_Infrastructure_Engineer_Complete_Product_Plan_React-2.md).)

## Architecture

```
React (Vite, TanStack, Tailwind)  ──▶  FastAPI  ──▶  PostgreSQL (pgvector)
        dashboard / inventory            REST API        generic `resources` table
                                            │
                                       ARQ worker  ──▶  Kubernetes API (kubeconfig)
                                    inventory sync (cron + on-demand)   via Redis queue
```

- **Generic inventory model:** every K8s object is stored in one `resources` table
  (normalized columns + JSONB manifest), upserted by `(cluster_id, uid)` and
  soft-deleted when it disappears from the cluster.
- **Provider-agnostic AI seam** (`app/ai/provider.py`) and **pgvector** are in place
  for Month 2 but not yet wired to any feature.

## Prerequisites

- Docker + Docker Compose
- Python 3.11+ and [uv](https://docs.astral.sh/uv/)
- Node 20+
- [`kind`](https://kind.sigs.k8s.io/) and `kubectl` (for the local dev cluster)
- A GitHub OAuth app (for login)

## 1. Infrastructure

```bash
docker compose up -d          # Postgres (pgvector) + Redis
```

## 2. Local Kubernetes cluster

```bash
kind create cluster --name ai-sre --config infra/kind-config.yaml
kubectl apply -k infra/sample-workloads     # seed namespaces/apps (incl. one broken pod)
kubectl get all -A
```

The seed includes an intentionally broken `checkout` deployment (references a
missing Secret → `CreateContainerConfigError`) so the dashboard's "broken pods"
callout has something real to show.

## 3. GitHub OAuth app

Create one at <https://github.com/settings/developers> with:

- **Homepage URL:** `http://localhost:5173`
- **Authorization callback URL:** `http://localhost:5173/auth/callback`

Then copy `.env.example` to `backend/.env` and fill in `GITHUB_CLIENT_ID`,
`GITHUB_CLIENT_SECRET`, and a random `SESSION_SECRET`
(`python -c "import secrets; print(secrets.token_urlsafe(48))"`).

> **Cookie note:** In dev the browser talks only to the Vite origin
> (`http://localhost:5173`), which proxies API calls to the backend, so the session
> cookie stays first-party. Set `BACKEND_URL=http://localhost:5173` and
> `FRONTEND_URL=http://localhost:5173` in `backend/.env` to match the OAuth callback.

## 4. Backend

```bash
cd backend
uv venv && uv pip install -e .
uv run alembic upgrade head                 # create tables
uv run uvicorn app.main:app --reload        # http://localhost:8000
# in a second terminal — background inventory sync worker:
uv run arq app.worker.settings.WorkerSettings
```

Check: `curl localhost:8000/healthz` → `{"status":"ok"}`.

## 5. Frontend

```bash
cd frontend
npm install
npm run dev                                 # http://localhost:5173
```

Open <http://localhost:5173>, sign in with GitHub, then **Clusters → Connect**:
name `kind-ai-sre`, context `kind-ai-sre`. The first sync runs immediately; the
worker re-syncs every `SYNC_INTERVAL_MINUTES`.

## Verifying it works

Inventory in the DB should match the cluster:

```bash
docker compose exec db psql -U aisre -d aisre \
  -c "SELECT kind, count(*) FROM resources WHERE deleted_at IS NULL GROUP BY kind ORDER BY kind;"
kubectl get pods -A | wc -l   # compare with the Pod count above
```

**Drift test** (proves live sync + soft-delete):

```bash
kubectl scale deploy/api -n shop --replicas=4    # then click "Sync now" in the UI
kubectl delete deploy/frontend -n shop           # its resources become soft-deleted
```

The dashboard pod count follows the scale; deleted resources drop out of the
default inventory view.

## Layout

| Path | What |
|------|------|
| `backend/app/api/` | Auth, clusters, inventory REST endpoints |
| `backend/app/k8s/collector.py` | Generic inventory collection + upsert/soft-delete |
| `backend/app/worker/` | ARQ sync task + cron schedule |
| `backend/app/ai/provider.py` | Provider-agnostic LLM seam (Month 2 foundation) |
| `frontend/src/routes/` | Login, dashboard, clusters, inventory pages |
| `infra/` | kind config + sample workloads |

## Repo teardown

```bash
kind delete cluster --name ai-sre
docker compose down -v
```
