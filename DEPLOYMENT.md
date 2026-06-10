# HydroAutoCA Deployment

## Local stack

1. Ensure the Vaultwarden item for HydroAutoCA is populated and `nexus-inject`/`nexus-svc-inject` is loading `POSTGRES_PASSWORD`, `JWT_SECRET`, and related runtime values.
2. Run `docker compose up --build -d` from a shell with those variables injected.
3. Apply Prisma migrations:
   ```bash
   docker compose exec -T backend npx prisma migrate deploy --schema prisma/schema.prisma
   ```
4. Verify locally:
   ```bash
   ./scripts/smoke-test.sh
   ```
5. The frontend will be on `http://localhost:8080`.
6. The backend will be on `http://localhost:3001`.

Current host port layout:

- HydroAutoCA frontend: `8080`
- HydroAutoCA backend: `3001`
- Grafana: `3003`
- PostgreSQL: internal Docker network only

Health endpoints:

- Liveness: `http://localhost:3001/api/health/live`
- Readiness: `http://localhost:3001/api/health/ready`
- Proxy health: `http://localhost:8080/api/health/ready`

## Cloudflare Tunnel

The frontend container terminates browser traffic and proxies `/api` to the backend service, so the tunnel should target the frontend, not the backend.

If your `cloudflared` instance runs on the Proxmox VM host:

1. Keep the compose frontend published on host port `8080`.
2. Keep `hydro.roonytoony.dev` pointed at `http://localhost:8080`.
3. Keep `grafana.roonytoony.dev` pointed at `http://localhost:3003`.
4. Restart `cloudflared`.

Example ingress fragment:

```yaml
ingress:
  - hostname: grafana.roonytoony.dev
    service: http://localhost:3003
  - hostname: hydro.roonytoony.dev
    service: http://localhost:8080
  - service: http_status:404
```

## Prisma

For local non-Docker development:

```bash
npm run prisma:generate
npm run prisma:migrate
```

For the Compose deployment:

```bash
docker compose exec -T backend npx prisma migrate deploy --schema prisma/schema.prisma
```

## Smoke test

Run:

```bash
./scripts/smoke-test.sh
```

This verifies:

- frontend on `8080`
- backend on `3001`
- direct and proxied readiness
- project CRUD plus well creation end-to-end
