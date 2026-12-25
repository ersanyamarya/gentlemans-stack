---
name: service-handler-tests
description: "Write, audit, debug, or improve Vitest tests for this repo's service handlers, auth middleware, oRPC routers, and Hono transport. Use when testing handler branching, contracts, RBAC, logging, or HTTP mapping with injected dependency doubles; not Mongoose repository or infrastructure-adapter integration tests."
argument-hint: "Describe the service handler, middleware, router, or transport behavior"
---

# Service Handler Tests

Inject doubles for repositories and adapters; memory servers test implementations, never the handlers that consume them.
Mongoose repositories belong to `domain-repository-tests`, libraries and connectors to `library-adapter-tests`.

Read the service's `src/lib/create-app.ts`, the contract (`contracts/workspace-contracts/src/workspace.contract.ts`) and, for
access rules, `services/iam-service/src/lib/handlers/implementers.ts`: `open` needs a signed-in user, `guarded` also checks
the contract's `intent`.

## Workflow

1. List behaviors: success, dependency arguments, 401, 403, contract validation, handler branches, dependency failure.
2. Build schema-valid data (`generateObjectId()` from `@gentlemans-stack/test-support`, ISO date strings).
3. Double each dependency with `createDependencyDouble<T>(methodNames)`.
4. Build the app with the service's own `create<Name>ServiceApp(...)` and drive it through `app.fetch`; no hand-rolled
   router, port or Supertest. Use `createRouterClient` to call one procedure without HTTP.
5. Assert the status or output first, then the collaborator call.

The [spec pattern](./references/spec-patterns.md) is a complete example. `services/iam-service/__tests__/` runs real
repositories on a memory server, so copy its request helpers, not its setup.

## Auth

Run the service's real auth chain and fake only where identity comes from.

- iam-service: the session middleware needs only `auth.api.getSession`; stub it.
- `createAuthenticateMiddleware(authProvider)`: pass a fake `AuthProvider`, or `createDevAuthProvider()`, which takes any
  bearer token as the principal id and grants `admin`.
- Testing the middleware itself: cover no token (401 `missing_token`), a throwing provider or an unclaimed token (401
  `invalid_token`), an `AppError` from the provider passing through unchanged (403 stays 403, 429 stays 429) and a missing
  role (403 `insufficient_role`).
- `createRequireIntent`, or a product's own intent middleware: in handler specs that bypass it, use
  `createPassThroughMiddleware` and arrange the context. In its own spec, cover a procedure with no intent (500, not 403), an
  intent the role does not grant (403) and a token scope that does not allow it.
- No real signing secret, JWKS endpoint or credential file.

## Rules

- Never import `src/main.ts`: it reads configuration, connects to Mongo and starts a listener on import.
- No global `evlog` setup; use `createRequestLoggerDouble`, and do not snapshot logs.
- `vi.mock` only for module-level SDKs you cannot inject.
- Specs live in `services/<service>/__tests__/*.spec.ts`. Finish with the service's `test` and `typecheck` targets and
  `pnpm check:mutations`.
