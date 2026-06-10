set shell := ["bash", "-lc"]

default:
    @just --list

# ── First-time setup ─────────────────────────────────────────────────

setup:
    #!/usr/bin/env bash
    set -euo pipefail
    : "${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD through Vaultwarden/nexus-inject before running setup}"
    export DATABASE_URL="${DATABASE_URL:-postgresql://${POSTGRES_USER:-hydroautoca}:${POSTGRES_PASSWORD}@127.0.0.1:5432/${POSTGRES_DB:-hydroautoca}?schema=public}"
    mkdir -p var/output var/uploads var/tile-cache var/branding
    echo "==> Installing Node dependencies..."
    npm install
    echo "==> Starting database container..."
    docker compose up -d db
    echo "==> Waiting for database to be healthy..."
    until docker compose exec -T db pg_isready -U "${POSTGRES_USER:-hydroautoca}" -d "${POSTGRES_DB:-hydroautoca}" -q 2>/dev/null; do
        sleep 1
    done
    echo "==> Generating Prisma client..."
    npm run prisma:generate
    echo "==> Applying database migrations..."
    npm --workspace server run prisma:migrate:deploy
    echo "==> Setting up Python environment..."
    if [[ ! -d python/venv ]]; then
        python3 -m venv python/venv
    fi
    ./python/venv/bin/pip install --quiet --upgrade pip
    ./python/venv/bin/pip install --quiet -r python/requirements.txt
    echo "==> Setup complete. Run 'just up' to start all services."

migrate:
    npm --workspace server run prisma:migrate:deploy

check:
    @echo "--- Node ---"
    @node --version
    @echo "--- Python worker ---"
    @if [[ -x python/venv/bin/python ]]; then \
        python/venv/bin/python -m hydroexport --help >/dev/null 2>&1 && echo "Local worker venv ready"; \
    else \
        echo "Local worker venv not initialized (run 'just setup' for local exports)"; \
    fi
    @echo "--- Docker ---"
    @docker compose ps
    @echo "--- Backend readiness ---"
    @docker compose exec -T backend wget -qO- http://127.0.0.1:3001/api/health/ready | python3 -m json.tool

# ── Development ──────────────────────────────────────────────────────

dev:
    npm run dev

build:
    npm run build

# ── Docker Compose ───────────────────────────────────────────────────

up:
    #!/usr/bin/env bash
    set -euo pipefail
    docker compose up --build -d

down:
    docker compose down

logs:
    docker compose logs -f --tail=100

ps:
    docker compose ps

restart:
    docker compose restart

shell-backend:
    docker compose exec backend /bin/sh

shell-db:
    docker compose exec db /bin/sh

# ── Health & diagnostics ─────────────────────────────────────────────

health:
    curl -sS http://127.0.0.1:3001/api/health/ready | python3 -m json.tool

frontend:
    curl -sS -I http://127.0.0.1:8080

# ── Prisma ───────────────────────────────────────────────────────────

prisma-generate:
    npm run prisma:generate

prisma-migrate:
    npm run prisma:migrate

# ── Teardown ─────────────────────────────────────────────────────────

clean:
    docker compose down -v
