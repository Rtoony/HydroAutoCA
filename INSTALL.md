# HydroAutoCA Install

## Prerequisites

| Tool | Recommended version | Purpose |
| --- | --- | --- |
| Docker Engine + Compose | 24+ | PostgreSQL and production stack |
| Node.js | 22 LTS | Workspace install, Prisma, backend/frontend builds |
| Python | 3.12+ | Local export worker virtualenv |
| `just` | latest | Task runner for setup and lifecycle commands |

## Quick Start

```bash
git clone <repo-url>
cd HydroAutoCA
just setup
just up
```

`just setup` is the canonical first-run flow. It does all of the deployment bootstrap in one command:

1. Uses the environment already injected by `nexus-inject` or `nexus-svc-inject` and derives `DATABASE_URL` if you did not set one explicitly.
2. Creates persistent runtime directories under `./var/`.
3. Installs the Node workspace dependencies.
4. Starts the PostgreSQL container and waits for it to accept connections.
5. Generates the Prisma client.
6. Applies all committed Prisma migrations.
7. Creates `python/venv` and installs the worker dependencies from `python/requirements.txt`.

After `just up`, the stack is available at:

- Frontend: `http://localhost:8080`
- Backend API: `http://localhost:3001/api`
- Readiness: `http://localhost:3001/api/health/ready`

## Required Environment

Vaultwarden is the source of truth for the compose deployment. Do not create `.env` files in this repo.

Two variables matter more than the rest:

- `DATABASE_URL`: Prisma and the backend use this exact connection string. `just setup` will synthesize it from `POSTGRES_*` values when absent.
- `PYTHON_BIN`: This must point at the worker interpreter that can import `hydroexport`. Local setup should use `./python/venv/bin/python`. Docker should use `/usr/bin/python3`.

## Environment Reference

### Core database and web settings

| Variable | Example | Notes |
| --- | --- | --- |
| `POSTGRES_DB` | `hydroautoca` | Compose database name |
| `POSTGRES_USER` | `hydroautoca` | Compose database user |
| `POSTGRES_PASSWORD` | `replace-me` | Required for compose startup |
| `DATABASE_URL` | `postgresql://hydroautoca:secret@127.0.0.1:5432/hydroautoca?schema=public` | Used by Prisma and the API |
| `BACKEND_PORT` | `3001` | Host port for API |
| `FRONTEND_PORT` | `8080` | Host port for frontend |
| `CLIENT_ORIGIN` | `http://localhost:8080` | Backend CORS origin |

### Worker/runtime settings

| Variable | Local value | Docker value | Notes |
| --- | --- | --- | --- |
| `PYTHON_BIN` | `./python/venv/bin/python` | `/usr/bin/python3` | Worker executable |
| `WORKER_CWD` | `./python` | `/app/python` | Directory containing `hydroexport` |
| `EXPORT_STORAGE_DIR` | `./var/output` | `/app/var/output` | Generated PDF/DXF/chart artifacts |
| `UPLOAD_STORAGE_DIR` | `./var/uploads` | `/app/var/uploads` | Imported source documents |
| `HYDROAUTOCA_TILE_CACHE_DIR` | `./var/tile-cache` | `/app/var/tile-cache` | Basemap cache persistence |
| `BRANDING_STORAGE_DIR` | `./var/branding` | `/app/var/branding` | Persistent logo asset directory |

## Persistent Data Layout

The compose deployment now uses project-local bind mounts for operational data:

- `var/output`: export artifacts
- `var/uploads`: imported files
- `var/tile-cache`: cached basemap tiles
- `var/branding`: organization logo files served from `/static/logos/...`

If you want a branding logo to persist across container rebuilds, place it under `var/branding` and reference it as `/static/logos/<filename>`.

## Verification

Run these after setup or deployment changes:

```bash
just check
just health
docker compose ps
```

The readiness endpoint returns HTTP `503` when the database is unavailable or when the Python worker runtime is missing, non-executable, or cannot import `hydroexport`.

## Useful Commands

```bash
just setup
just up
just down
just logs
just ps
just health
just check
```
