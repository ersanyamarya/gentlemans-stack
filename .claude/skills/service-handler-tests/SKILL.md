---
name: service-handler-tests
description: "Write, audit, debug, or improve Vitest tests for this repo's service handlers, auth middleware, oRPC routers, and Hono transport. Use when testing handler branching, contracts, RBAC, logging, or HTTP mapping with injected dependency doubles; not Mongoose repository or infrastructure-adapter integration tests."
argument-hint: "Describe the service handler, middleware, router, or transport behavior"
---

# Service Handler Tests

> Examples use the Todo resource from the gentlemans-stack template (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`, `services/todo-service`). If this repo has no Todo, use the reference resource its CLAUDE.md names, or the closest existing resource in the same layer, and keep the same pattern.

Create meaningful, isolated tests that preserve dependency-inversion boundaries. Prefer the narrowest boundary that proves the behavior.

## Boundary Router

| Subject under test                                              | Correct dependency boundary                                             |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Handler or service composition root                             | Inject typed repository/adapter doubles                                 |
| Auth middleware (`createAuthenticateMiddleware`, `requireRole`) | Inject a fake/stub `AuthProvider`; arrange the resulting `Principal`    |
| oRPC contract/handler composition                               | In-process Hono `app.fetch` or `createRouterClient`                     |
| Hono routes/status/headers/error mapping                        | In-memory Fetch API against `serviceServerApp`/`create<Name>ServiceApp` |
| Mongoose domain repository/schema/query                         | Use `domain-repository-tests`                                           |
| Shared library or infrastructure adapter                        | Use `library-adapter-tests`                                             |

Memory servers test infrastructure implementations, never handlers that consume repository or adapter abstractions.

## Required Inputs

Before changing tests, inspect:

- The service's composition root (e.g. `services/todo-service/src/lib/create-app.ts`) and every injected dependency.
- The procedure contract's detailed input, output schema, and declared errors (e.g. `contracts/todo-contracts/src/todo.contract.ts`).
- Which procedures are public vs. behind `requireRole(...)` in the composition root — see how `createTodoServiceApp` splits `publicImplementer`/`protectedImplementer` and leaves `list` open while guarding `create`/`complete`/`delete`.
- Dependency interfaces only; inspect implementations solely to understand an undocumented contract, not to reproduce internals in assertions.
- The service's Vitest config, spec tsconfig, package manifest, resolved Nx test target, and existing specs (e.g. `services/todo-service/__tests__/app.spec.ts`).
- `@gentlemans-stack/test-support` before creating generic logger, middleware, or dependency-double helpers.

Repair the smallest discovery, TypeScript, or dependency blocker. Add packages through pnpm workspace/catalog commands and run Nx sync after reference changes.

## Handler/Transport Workflow

1. List observable behavior: success result, dependency arguments, auth denial (401 with no/invalid token), authorization denial (403 with insufficient role), dependency failure, and conventionally observable logging.
2. Build schema-valid portable data. Use `generateObjectId()` from `@gentlemans-stack/test-support` for realistic serialized Mongo-backed IDs and ISO strings for public dates.
3. Create a fresh domain-named wrapper around `createDependencyDouble<T>()`, such as `createTodoDouble = () => createDependencyDouble<TodoDomainRepository>(["list", "create", "complete", "delete"])`.
4. Build the app per test (or reset all mutable doubles before rebuilding it) by calling the service's own `create<Name>ServiceApp({ domains: { todo: todoDouble }, ... })` — don't hand-roll a parallel router.
5. Drive it through `app.fetch(new Request(...))` for a real HTTP-shaped assertion (status, headers, body), matching `services/todo-service/__tests__/app.spec.ts`; use `createRouterClient` when you want to invoke a single procedure directly without HTTP framing.
6. Assert output or typed error/status first, then the important collaborator interaction (e.g. `expect(todo.create).toHaveBeenCalledWith("Write plan")`).
7. Cover meaningful contract validation, handler branches, exact auth/role boundaries (missing bearer token → 401, wrong/no role → 403), and dependency failure propagation.
8. Run the narrow Nx test target, service typecheck, lint/format, and focused coverage.

See [handler and transport patterns](./references/spec-patterns.md).

## Dependency Doubles

- If a fixture or helper is reusable and domain-agnostic, add it to `@gentlemans-stack/test-support` instead of duplicating it in a service suite. Keep resource-specific data and repository-double wrappers local to the consuming tests.
- Inject domain repository and external-adapter doubles into the service composition root's `domains` param — don't reach into module internals.
- Never export Vitest mocks from production repository files or runtime package entry points.
- Promote only domain-agnostic helpers used across packages into `@gentlemans-stack/test-support` (it already provides `createDependencyDouble`, `createRequestLoggerDouble`, `createRequestContext`, `createPassThroughMiddleware`).
- Prefer dependency injection over `vi.mock`.
- Use `vi.mock` only for unavoidable module-level external SDK APIs, and declare it before importing the subject when hoisting matters.
- Do not mock Zod schemas, oRPC contracts, or the handler under test.
- Never make live MongoDB or network calls in a handler unit test.

## Auth

This repo's auth seam is `libs/auth`'s `AuthProvider` contract (`verifyToken(token, { context, procedure }) → Principal | undefined`, where `Principal` is `{ claims, id, roles }`), not a vendor SDK. Vendor providers live in platform packages; a service test injects a fake provider rather than mocking a vendor SDK.

- For normal handler tests, exercise the real `createAuthenticateMiddleware`/`requireRole` chain (as `services/todo-service`'s composition root does) with a request carrying (or omitting) an `authorization: Bearer <token>` header — no need to stub a token verifier, since the default `DevAuthProvider` trusts whatever token string is sent as the principal id and grants a fixed role set.
- When testing `createAuthenticateMiddleware`/`requireRole` in isolation from a specific service, inject a fake `AuthProvider` (`{ verifyToken: vi.fn() }`) and cover: missing token (401, `cause: "missing_token"`), a provider that throws/rejects (401, `cause: "invalid_token"`), a token no provider claims (401, `cause: "invalid_token"`), an `AppError` a provider throws passing through unchanged (a refused scope stays 403, a rate limit stays 429), and a resolved `Principal` missing a required role (403, `cause: "insufficient_role"`).
- Intent-based RBAC (a product's own `authorize`-style middleware calling `authenticateRequest`, then checking the procedure's `intent` meta against the caller): replace it with `createPassThroughMiddleware` in handler specs and arrange the caller's context directly. In the middleware's own spec, cover a procedure with no intent meta (a server-side 500, not a 403), an intent the caller's roles do not grant (403), and an access token whose scope does not allow the intent (403 from the provider, before any handler runs). The policy (which roles grant which intents) stays in the product's model and is unit-tested there as pure functions.
- Never use a real signing secret, JWKS endpoint, or credential file in a unit test — `JwtAuthProvider` itself is exercised with a locally-generated test key/secret if it needs direct coverage, never a real one.

## Logger

- Never initialize global `evlog` in handler tests.
- Use a fresh structural logger double (`createRequestLoggerDouble` from `@gentlemans-stack/test-support`).
- Assert only handler steps, compact target identifiers, auth denials, or normalized transport errors required by convention.
- Do not snapshot full logs.

## Transport

Use in-memory Hono Fetch only for route matching, headers, status codes, OpenAPI behavior, and transport error normalization. Compose the service's own `create<Name>ServiceApp(...)` (which wraps `serviceServerApp`) and invoke its Fetch-compatible `fetch` function; do not open a network port or add Supertest.

Never import `services/<service>/src/main.ts` directly in a test: it reads configuration, initializes external systems (Mongo), starts a listener, and registers process hooks at import time. The composition root (`create-app.ts`) is the injectable factory to import instead.

## Placement

Service specs use `*.spec.ts` under `services/<service>/__tests__/`, mirroring `services/todo-service/__tests__/app.spec.ts`. Confirm both Vitest and the spec tsconfig discover that directory and imported service source.

## Completion Criteria

- Critical success, validation, authentication/authorization, and failure paths are independent and descriptive.
- External dependencies are injected doubles or tightly scoped SDK mocks.
- No live infrastructure or composition-root side effects occur.
- Tests pass through Nx and the service typechecks.
- `pnpm check:mutations` lists no gap you can close with a test.
- Lint/format and focused coverage pass without excluding newly tested production logic.
- Any production refactor is minimal and creates an explicit dependency seam.
