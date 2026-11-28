# @gentlemans-stack/iam-service

Generated Hono/oRPC service shell. It includes health, Scalar docs, OpenAPI, RPC, and REST transports, a `DevAuthProvider`-backed authenticate middleware, and no product procedures yet.

## Configuration

Add these values to the repository root `.env`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGO_URI` | required | The MongoDB URI shared by every service (the `gentlemans-stack` database). The local value is the top of `.env.example`. |
| `IAM_SERVICE_AUTH_SECRET` | required, at least 32 characters | Signing secret for session cookies. Env only; never logged. |
| `IAM_SERVICE_BASE_URL` | `http://localhost:3001` | Public origin of the auth endpoints. |
| `IAM_SERVICE_TRUSTED_ORIGINS` | `http://localhost:4200` | Comma-separated browser origins allowed to call the auth endpoints. |
| `IAM_SERVICE_API_ADDRESS` | required | Externally advertised service address. |
| `IAM_SERVICE_API_HOST` | `0.0.0.0` | Listener host. |
| `IAM_SERVICE_API_PORT` | `3001` | Listener port. |

`LOG_LEVEL` and `NODE_ENV` are shared logging/runtime configuration.

## Better Auth

Better Auth 1.7.x is mounted at `/api/auth/*` through the `mounts` option of `serviceServerApp` (see [libs/server-setup](../../libs/server-setup/README.md#mounts)).

- Plugins: `admin`, `bearer` and `openAPI`. The `openAPI` plugin's own reference page is disabled; its endpoints appear on `/docs` under `/auth/...`.
- Sign-up and sign-in with email and password are enabled.
- Sessions are Better Auth's database sessions, carried by the session cookie. The `bearer` plugin returns a `set-auth-token` header, so non-browser clients can send `Authorization: Bearer`.
- Better Auth writes its collections (`user`, `session`, `account` and `verification`) into the shared `gentlemans-stack` database, next to the service's own. Only this service writes them.
- The adapter receives both `client` and `db` (`mongodbAdapter(db, { client })`), so Better Auth's multi-document writes run in transactions. This requires a replica set in every environment: local infra runs one (see [LOCAL_INFRA](../../LOCAL_INFRA/README.md#replica-set)), and production must be a replica set or Atlas.

Run locally:

```bash
pnpm infra:up
pnpm nx run iam-service:serve   # with the variables from Configuration set in the root .env
```

Tests run against an in-memory MongoDB:

```bash
pnpm nx run iam-service:test
```

## API

| Route | Description |
| --- | --- |
| `/` | Health check (the `healthRoute` default). |
| `/docs` | Interactive API reference (Scalar). |
| `/openapi.json` | Generated OpenAPI 3.1 spec, including the Better Auth endpoints under `/auth/...`. |
| `/api/*` | REST-style oRPC endpoints. |
| `/rpc/*` | oRPC endpoints for typed TypeScript clients. |
| `/api/auth/*` | Better Auth endpoints. |

## Complete the service

1. Generate a contract under `contracts/<name>-contracts`, add it with the generator's `--contracts` option, and implement its procedures in `src/lib/create-app.ts` and, if needed, generate a domain in `domains/<name>-domain`.
2. Replace the empty router in `src/lib/create-app.ts` with the contract's typed handlers, using `requireRole(...)` from `@gentlemans-stack/auth` where a procedure needs authorization.
3. Register only this service's shared OpenAPI schemas in `src/lib/openapi-schemas.ts`.
4. Swap `createDevAuthProvider()` for `createJwtAuthProvider(...)` in `src/lib/create-app.ts` once real authentication is needed.

## Commands

- `pnpm nx serve iam-service` — run locally.
- `pnpm nx test iam-service` — run service tests.
- `pnpm nx typecheck iam-service` — type-check the service and dependencies.
- `pnpm nx build iam-service` — create the deployable bundle.
- `pnpm nx prune iam-service` — create the deployment manifest and workspace modules.
- `pnpm nx docker:build iam-service` — build the container image.
