# HydroAutoCA

HydroAutoCA is now structured as a production-oriented full-stack app:

- `client/`: React + Vite + TypeScript + TailwindCSS + React Query + Zustand
- `server/`: Express + Prisma + Zod
- `server/prisma/schema.prisma`: PostgreSQL schema for organizations, users, projects, wells, and sample events
- `docker-compose.yml`: PostgreSQL, backend API, and frontend UI stack

## Local development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Load secrets through `nexus-inject`; do not create `.env` files.
3. Generate Prisma client and run migrations against PostgreSQL:
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   ```
4. Start both apps:
   ```bash
   npm run dev
   ```

Frontend runs on `http://localhost:3000`, backend on `http://localhost:3001`.

## Build verification

```bash
npm run build:server
npm run build:client
```

## Deployment

See [DEPLOYMENT.md](/home/rtoony/projects/HydroAutoCA/DEPLOYMENT.md) for Docker Compose and Cloudflare Tunnel routing notes for `hydro.roonytoony.dev`.

## Runtime checks

- Liveness: `GET /api/health/live`
- Readiness: `GET /api/health/ready`
- Compatibility alias: `GET /api/health`
