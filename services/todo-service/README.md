# todo-service

Hono/oRPC service implementing `todoContract` against `todo-domain`. It is the boilerplate's worked example (contract, domain, service and `todo-ui` wired end to end), with health, Scalar docs, OpenAPI, RPC and REST transports, workspace-scoped authorization, and the todo domain repository.

## API

- `createTodoServiceApp`: builds the service app; `loadTodoServiceConfig`: reads its config; `loadMigrationConfig`: the part `src/migrate.ts` needs.
- `createClientIpRateLimitMiddleware`: rate limiting per client IP (last `x-forwarded-for` entry).
- `serviceOpenApiSchemas`: schemas merged into the OpenAPI document; type `TodoServiceDomains`.

## Endpoints

Every procedure takes `workspaceId` and goes through `createAuthenticateMiddleware` and then `createRequireIntent` (`isRoleAllowed` from `workspace-model`), in `src/lib/create-app.ts`. No credential is a 401; a user who is not a member is a 403 `not_a_member`; a role without the procedure's intent (`todo:read`, `todo:create`, `todo:complete`, `todo:delete`) is a 403 `insufficient_role`. `delete` loads the todo first: an id that is not in the workspace is `RESOURCE_NOT_FOUND`, and a `member` deleting another member's todo is `USER_UNAUTHORIZED` `insufficient_role`; admins and owners delete any.

`createTodoServiceApp` takes `authProvider` and `resolveRole` as parameters. `main.ts` passes `createIamSessionAuthProvider` (forwards the caller's session cookie or bearer token to IAM `GET /api/auth/get-session`, with an `AbortSignal` timeout) and a `resolveRole` backed by `createWorkspaceDomainRepository(...).findMemberRole` on the shared Mongo connection (read-only). The browser cookie reaches todo-service only when todo-ui, IAM and todo-service are on one site (localhost ports count), and `corsOrigins` (credentialed CORS for `/rpc` and `/api`) lists the todo-ui origins. A test passes `createDevAuthProvider` and a fake `resolveRole`, so no IAM is needed.

`delete` is recorded as `todo.deleted` (`createAuditMiddleware`, placed after authenticate and before the intent guard, so a refused delete is a `denied` row and a missing todo a `failed` one). Reading the trail is `audit.list` on iam-service.

`list` is cached (`.meta({ cache: ["todo"] })`); `create`, `complete`, and `delete` invalidate that cache (`.meta({ invalidatesCache: ["todo"] })`) after a successful write (see `createCacheMiddleware` in `cache`), attached in `src/lib/create-app.ts` after the intent guard, so a cached list is never served to a caller who may not read it. The cache key includes the input (so `workspaceId`); the tag is shared, so a write in one workspace drops every workspace's cached list (correct, a little eager).

`create` and `update` accept an `Idempotency-Key` header: a retry with the same key and input gets the first response instead of
a second write. Reusing a key for other input, or retrying while the first call runs, returns `409 RESOURCE_CONFLICT`. Keys are
in MongoDB, saved in the same transaction as the write, so MongoDB must be a replica set
([libs/idempotency](../../libs/idempotency/README.md)). `update` sends the `version` it read; an old one is refused.

`create` is rate limited per client IP (`.meta({ rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })`). A refused call returns `429 RATE_LIMIT_EXCEEDED` with a `Retry-After` header. The client address is the last `x-forwarded-for` entry (`TRUSTED_PROXY_HOPS` in `createClientIpRateLimitMiddleware`, `@gentlemans-stack/server-setup/client-ip-rate-limit`). The limiter is `rate-limit` backed by Redis, in its own namespace so cache invalidation never clears rate-limit windows. The service starts and works without Redis: it skips the cache and the limit, and logs a warning.

## Extend this example

1. Add a procedure: give its contract an `intent` and a `workspaceId` input, then implement it on the guarded implementer in `src/lib/create-app.ts`.
2. Register any additional shared OpenAPI schemas in `src/lib/openapi-schemas.ts`.

## Configuration

Add these values to the repository root `.env`.

- `MONGO_URI`: MongoDB connection URI, shared by every service.
- `TODO_SERVICE_REDIS_URI`: Redis connection URI, used for response caching and rate-limit windows.
- `TODO_SERVICE_CACHE_TTL_MS`: default cache entry TTL in milliseconds; defaults to `30000`.
- `TODO_SERVICE_IDEMPOTENCY_TTL_MS`: how long `Idempotency-Key` answers are kept; 30 days, and no less.
- `TODO_SERVICE_API_ADDRESS`: externally advertised service address.
- `TODO_SERVICE_API_HOST`: listener host; defaults to `0.0.0.0`.
- `TODO_SERVICE_API_PORT`: listener port; defaults to `33002`.
- `TODO_SERVICE_IAM_URL`: IAM base URL used to verify sessions; defaults to `http://localhost:33001`.
- `TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS`: how long a verified session is trusted without asking IAM (capped at 300000); defaults to `60000`.
- `TODO_SERVICE_IAM_TIMEOUT_MS`: timeout of the IAM session call; defaults to `3000`.
- `TODO_SERVICE_TRUSTED_ORIGINS`: comma-separated exact todo-ui origins allowed to call with cookies, no wildcards; defaults to `http://localhost:4200`.
- `LOG_LEVEL` and `NODE_ENV`: shared logging/runtime configuration.

## Migrations

Changes to stored records are in `domains/todo-domain/src/todo.migrations.ts`. `src/migrate.ts` runs them as a deploy step
of its own, before a version that needs them takes traffic; the service never does. It needs only `MONGO_URI` and, when set,
`MONGO_DB_NAME`.

- Run `pnpm nx run todo-service:migrate`, first with `--dry-run`, which only lists what would run. `pnpm nx migrate` is Nx's own command.
- In the image, start Node with `migrate.js` instead of `main.js`.

## Purging the todos of deleted workspaces

Deleting a workspace in `iam-service` removes its document but leaves its todos here. `src/purge-todos.ts` deletes the todos whose
workspace is no longer in the `workspaces` collection, including ones left by earlier deletions. A workspace that is still stored keeps
its todos.

```bash
pnpm nx run todo-service:purge-todos                  # dry run: lists the workspaces and how many todos each has
pnpm nx run todo-service:purge-todos --args=--apply   # deletes them for good
```

- In the image, start Node with `purge-todos.js` (and `--apply`) instead of `main.js`. It needs `MONGO_URI` and `MONGO_DB_NAME`.
- It deletes nothing if a workspace cannot be read, if a todo has a malformed workspace id, or if the database has no workspace at all.
- A second run finds nothing to delete.

## Commands

```bash
pnpm nx run todo-service:typecheck          # type-check the service and its dependencies
pnpm nx run todo-service:test               # run the service tests
pnpm nx run todo-service:serve              # run locally
pnpm nx run todo-service:build              # create the deployable bundle
pnpm nx run todo-service:prune              # create the deployment manifest and workspace modules
pnpm nx run todo-service:sync-deploy-deps   # check the bundle dependencies against the deploy manifest
pnpm nx run todo-service:migrate            # change stored records before a deploy (--dry-run: only list)
pnpm nx run todo-service:purge-todos        # list the todos of deleted workspaces (--args=--apply: delete)
pnpm nx run todo-service:docker:build       # build the container image
pnpm nx run todo-service:docker:run         # run the container image
```
