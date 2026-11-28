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
| `IAM_SERVICE_APP_NAME` | `gentlemans-stack-iam-service` | Prefix of every auth cookie, for example `gentlemans-stack-iam-service.session_token`. |
| `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` | `300` | How long a browser request trusts the signed session cookie before the database is read again. |
| `IAM_SERVICE_SESSION_EXPIRES_DAYS` | `7` | Session lifetime. |
| `IAM_SERVICE_COOKIE_DOMAIN` | unset | Parent domain (for example `example.com`) that makes sibling subdomains share the session. Unset for a single host. |
| `IAM_SERVICE_CLIENT_IP_HEADER` | unset (`x-forwarded-for`) | Header the client IP is read from for rate limits. Name only a header your proxy overwrites; behind none, clients can spoof it and dodge the limits. |
| `IAM_SERVICE_TRUSTED_PROXIES` | unset | Comma-separated proxy IPs or CIDRs allowed to append to a multi-hop `IAM_SERVICE_CLIENT_IP_HEADER`. |
| `IAM_SERVICE_API_ADDRESS` | required | Externally advertised service address. |
| `IAM_SERVICE_API_HOST` | `0.0.0.0` | Listener host. |
| `IAM_SERVICE_API_PORT` | `3001` | Listener port. |

`LOG_LEVEL` and `NODE_ENV` are shared logging/runtime configuration.

## Better Auth

Better Auth 1.7.x is mounted at `/api/auth/*` through the `mounts` option of `serviceServerApp` (see [libs/server-setup](../../libs/server-setup/README.md#mounts)).

- Plugins: `admin`, `bearer` and `openAPI`. The `openAPI` plugin's own reference page is disabled; its endpoints appear on `/docs` under `/auth/...`.
- Sign-up and sign-in with email and password are enabled.
- Sessions are Better Auth's database sessions, carried by the session cookie. The `bearer` plugin returns a `set-auth-token` header, so non-browser clients can send `Authorization: Bearer`.
- Sessions and revocation: with the cookie cache on, a browser request stays valid for up to `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` after the session is revoked; a bearer request is checked against the database every time and is rejected at once.
- Same-site: the browser sends the session cookie only to hosts on the same site as the IAM service (same registrable domain, or one reverse proxy; `localhost` ports count as one site).
- Rate limits (Better Auth's own, stored in the database, per client IP): sign-in, sign-up, `change-password` and `admin/set-user-password` 5 per minute, `admin/ban-user`, `admin/remove-user` and `admin/create-user` 10 per minute, password reset 3 per minute. oRPC procedures use `libs/rate-limit`.
- Roles: `admin` plugin, default role `user`, admin role `admin` (application-wide; per-tenant roles come later). Sign-up never grants a role. Seed the first admin as an operator (for example `auth.api.createUser({ body: { role: "admin", ... } })` from a one-off script, or set `role` on the user document); there is no env-based promotion, because an unverified sign-up with a known address could claim it. An admin cannot ban or remove themselves (Better Auth refuses, `YOU_CANNOT_BAN_YOURSELF` / `YOU_CANNOT_REMOVE_YOURSELF`) or change their own role through `admin/set-role` or `admin/update-user` (a `hooks.before` guard in `src/lib/auth.ts`, 400 `CANNOT_CHANGE_OWN_ROLE`).
- Production guards: startup fails when `NODE_ENV=production` and `IAM_SERVICE_BASE_URL` is not https or the secret is the example value; trusted origins must be exact (no `*`). The request log skips `/api/auth/reset-password/**`, whose URL carries the reset token.
- The shared `gentlemans_stack` database user can read Better Auth's collections. In production give iam-service its own user or database.
- Password-reset and verification mails are only logged (event and user id). The token and URL are never logged.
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
