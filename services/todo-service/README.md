# @gentlemans-stack/todo-service

Hono/oRPC service implementing `todoContract` against `todo-domain`. This is the boilerplate's worked example: contract → domain → service → (`todo-ui`) wired end to end.

It includes health, Scalar docs, OpenAPI, RPC, and REST transports, a `DevAuthProvider`-backed authenticate middleware, and the todo domain repository.

## API

- `createTodoServiceApp`: builds the service app; `loadTodoServiceConfig`: reads its config.
- `createTodoRateLimitMiddleware`, `resolveClientIp`: rate limiting and client IP helpers.
- `serviceOpenApiSchemas`: schemas merged into the OpenAPI document; type `TodoServiceDomains`.

## Endpoints

`list` is open (no bearer token required); `create`, `complete`, and `delete` go through `createAuthenticateMiddleware` + `requireRole()` (authentication required, no specific role) — see `src/lib/create-app.ts`.

`list` is cached (`.meta({ cache: ["todo"] })`); `create`, `complete`, and `delete` invalidate that cache (`.meta({ invalidatesCache: ["todo"] })`) after a successful write — see `@gentlemans-stack/cache`'s `createCacheMiddleware`, attached once in `src/lib/create-app.ts`.

`create` is rate limited per client IP (`.meta({ rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })`). A refused call returns `429 RATE_LIMIT_EXCEEDED` with a `Retry-After` header. The client address is the last `x-forwarded-for` entry (`TRUSTED_PROXY_HOPS` in `src/lib/rate-limit.ts`). The limiter is `@gentlemans-stack/rate-limit` backed by Redis, in its own namespace so cache invalidation never clears rate-limit windows.

## Configuration

Add these values to the repository root `.env`:

- `MONGO_URI` — MongoDB connection URI, shared by every service.
- `TODO_SERVICE_REDIS_URI` — Redis connection URI, used for response caching and rate-limit windows.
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
