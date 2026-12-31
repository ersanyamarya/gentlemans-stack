# auth-iam

The IAM side of authentication: a session provider that asks `iam-service` who the caller is, and a guard that checks the
caller's role in a workspace. It builds on the contract in [`@gentlemans-stack/auth`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/libs/auth/README.md).

## Install

```bash
pnpm add @gentlemans-stack/auth-iam @gentlemans-stack/app-errors @orpc/server
```

Required peers: `@gentlemans-stack/app-errors` ^1.2.0 and `@orpc/server` ^1.17.4.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createIamSessionAuthProvider, type IamSessionRequestContext } from "@gentlemans-stack/auth-iam";

const sessionAuth = createIamSessionAuthProvider<IamSessionRequestContext>({
	cacheTtlMs: 60_000,
	fetch: (url, init) => fetch(url, init),
	getSessionUrl: () => "http://iam-service:3000/api/auth/get-session",
});
```

## API

| Export | What it does |
| --- | --- |
| `createRequireIntent<TContext, TIntent, TRole>({ getWorkspaceId?, isIntentAllowed, resolveRole })` | oRPC middleware for intent-based RBAC. Reads the procedure's `meta.intent` (none → a plain error, never a pass), the workspace id from `input.workspaceId` (override with `getWorkspaceId`; missing → `INPUT_VALIDATION_ERROR`), and asks `resolveRole({ context, userId, workspaceId })`. No role → 403 `not_a_member`; `isIntentAllowed(intent, role)` false → 403 `insufficient_role`; otherwise `membership: { role, workspaceId }` is added to context. Roles and intents are plain strings; the caller injects them (the table is `ROLE_INTENTS` in `workspace-model`). Declare `intent?` in the contract's meta type. Handlers should use `context.membership.workspaceId`, not the input. |
| `createIamSessionAuthProvider<TContext>({ cacheTtlMs, fetch, getSessionUrl, now? })` | Session auth for every service: forwards the request's session cookie (or bearer token) unchanged to IAM `get-session` and returns the `Principal` (`id`, `roles` from the admin role, `claims` email/name/image). A refused session, banned user, 5xx or network error throws `USER_UNAUTHENTICATED` (`invalid_token`); it never passes. A 429 throws `RATE_LIMIT_EXCEEDED`, because the session may be fine. Caches successes by a SHA-256 of the credential for `min(cacheTtlMs, 300 s)` (and not past `session.expiresAt`), at most 1000 entries. Never logs the credential. Put it **last** in a chain (it claims every credential), and do not combine it with `createJwtAuthProvider`. Pass a `fetch` with `AbortSignal.timeout` to bound a hung IAM. |

Types: `RequireIntentContext`, `RequireIntentDeps`, `RequireIntentMiddleware`, `IntentMeta`, `Membership`,
`IamSessionAuthProviderConfig`, `IamSessionClaims`, `IamSessionRequestContext`.

## Unauthorized causes

`createRequireIntent` throws `USER_UNAUTHORIZED` with `not_a_member` and `insufficient_role`. `USER_UNAUTHORIZED` metadata takes any string as `cause`, so a project adds its own, such as
`insufficient_plan_tier`, without changing the error model.

## Contributor commands

```bash
pnpm nx run auth-iam:typecheck   # type-check the package
pnpm nx run auth-iam:test        # run the Vitest suite
```
