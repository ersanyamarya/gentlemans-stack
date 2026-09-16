# @gentlemans-stack/todo-service

Hono/oRPC service implementing `todoContract` against `todo-domain`. This is the boilerplate's worked example: contract → domain → service → (`todo-ui`) wired end to end.

It includes health, Scalar docs, OpenAPI, RPC, and REST transports, a `DevAuthProvider`-backed authenticate middleware, and the todo domain repository.

## Endpoints

`list` is open (no bearer token required); `create`, `complete`, and `delete` go through `createAuthenticateMiddleware` + `requireRole()` (authentication required, no specific role) — see `src/lib/create-app.ts`.

`list` is cached (`.meta({ cache: ["todo"] })`); `create`, `complete`, and `delete` invalidate that cache (`.meta({ invalidatesCache: ["todo"] })`) after a successful write — see `@gentlemans-stack/cache`'s `createCacheMiddleware`, attached once in `src/lib/create-app.ts`.

## Configuration

Add these values to the repository root `.env`:

- `TODO_SERVICE_MONGO_URI` — MongoDB connection URI.
- `TODO_SERVICE_REDIS_URI` — Redis connection URI, used for response caching.
- `TODO_SERVICE_CACHE_TTL_MS` — default cache entry TTL in milliseconds; defaults to `30000`.
- `TODO_SERVICE_API_ADDRESS` — externally advertised service address.
- `TODO_SERVICE_API_HOST` — listener host; defaults to `0.0.0.0`.
- `TODO_SERVICE_API_PORT` — listener port; defaults to `3000`.
- `LOG_LEVEL` and `NODE_ENV` — shared logging/runtime configuration.

## Extend this example

1. Swap `createDevAuthProvider()` for `createJwtAuthProvider(...)` in `src/lib/create-app.ts` once real authentication is needed.
2. Add roles to `requireRole(...)` once a real RBAC policy exists — `requireRole()` with no arguments only checks authentication.
3. Register any additional shared OpenAPI schemas in `src/lib/openapi-schemas.ts`.

## Commands

- `pnpm nx serve todo-service` — run locally.
- `pnpm nx test todo-service` — run service tests.
- `pnpm nx typecheck todo-service` — type-check the service and dependencies.
- `pnpm nx build todo-service` — create the deployable bundle.
- `pnpm nx prune todo-service` — create the deployment manifest and workspace modules.
- `pnpm nx docker:build todo-service` — build the container image.
