---
name: library-adapter-tests
description: "Write, audit, debug, or improve Vitest tests for this repo's shared libraries and infrastructure adapters. Use for pure utilities, configuration loaders (libs/configuration), connectors (connectors/*), request-logger, error normalization (libs/app-errors), or libs/auth's providers (JWT, dev, access token, provider chain); not service handlers or Mongoose domain repositories."
argument-hint: "Describe the shared library or adapter behavior to test"
---

# Library and Adapter Tests

> Examples use the Todo resource from the gentlemans-stack template (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`, `services/todo-service`). If this repo has no Todo, use the reference resource its CLAUDE.md names, or the closest existing resource in the same layer, and keep the same pattern.

Choose the narrowest boundary that proves a shared library or adapter's public contract.

## Routing Rule

| Subject                                       | Boundary                                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Pure function, schema transform, error mapper | Direct unit test                                                                                    |
| Consumer of an injected adapter               | Typed dependency double                                                                             |
| `libs/configuration`'s `loadConfigFromEnv`    | Stub environment/filesystem boundary                                                                |
| `libs/request-logger`                         | Structural underlying logger double                                                                 |
| `connectors/mongodb-connector`                | Managed ephemeral MongoDB only when connection behavior is under test                               |
| `connectors/smtp-email-connector`             | Mock the transport (`nodemailer.createTransport`) or a local test SMTP server; never send real mail |
| `libs/app-errors`' normalizer                 | Direct unit test against representative thrown/caught error shapes                                  |
| `libs/auth`'s `JwtAuthProvider`               | Direct unit test with a locally-generated test signing key/secret — never a real one                |
| `libs/auth`'s `DevAuthProvider`               | Direct unit test (it's pure and synchronous — no I/O to double)                                     |
| `libs/auth`'s access-token provider and chain | Direct unit test with injected lookup, owner and rate-limiter doubles                               |

Use `service-handler-tests` for service handlers, auth middleware wiring, oRPC routers, and Hono transport. Use `domain-repository-tests` for Mongoose domain repositories under `domains/*`.

An in-memory server belongs only in an adapter integration suite. Consumers of that adapter receive a mock/double.

## Required Inspection

Before changing tests, inspect:

- The exported function/factory and injected dependencies (e.g. `createJwtAuthProvider(config)` returns an `AuthProvider`; connector packages follow `connectors/connector-factory`'s `ConnectorFactory` contract).
- The package's `package.json`, `tsconfig*`, Vitest config, Nx targets, existing tests, and README.
- Error contracts, cleanup requirements, and external side effects.
- `@gentlemans-stack/test-support` before creating duplicate generic fixtures.

Repair only the smallest setup blocker. Add dependencies using pnpm catalog/workspace commands and run Nx sync after project-reference changes.

## Reusable Test Support

- Before creating a generic fixture or helper, check `@gentlemans-stack/test-support` and reuse an existing utility when possible (`createDependencyDouble`, `createRequestLoggerDouble`, `createRequestContext`, `createPassThroughMiddleware`).
- Put reusable, domain-agnostic test doubles and fixtures in `@gentlemans-stack/test-support`; keep adapter-specific setup, protocol data, and integration lifecycle local to the owning suite.
- Do not add production-library or adapter dependencies to shared support just to make one test easier to arrange.

## Unit Workflow

1. List observable inputs, outputs, errors, and side effects.
2. Test pure code directly with table-driven cases where useful.
3. Inject `createDependencyDouble<T>()` for external collaborators rather than using module mocks.
4. Use `vi.mock` only for unavoidable module-scope SDK APIs (e.g. mocking `mongoose.createConnection` or `nodemailer.createTransport` at the boundary, not the connector's own logic).
5. Use `vi.stubEnv`/`vi.unstubAllEnvs` for environment tests.
6. Use fake timers only when time controls behavior, and restore them in cleanup.
7. Assert the public result/error first, then one important collaborator contract.

## Adapter Integration Workflow

Use a real ephemeral dependency only when testing connection, protocol, serialization, retry, pool, transaction, or lifecycle behavior implemented by the adapter itself.

- Start one managed server per suite, not per test.
- Isolate state with a unique database/index/namespace.
- Reset state in `afterEach`.
- Close the client before stopping the server in `afterAll`.
- Pin/cache native binaries when CI determinism requires it.
- Never silently fall back to a developer or production service.
- State the integration boundary in the suite name.

See [library and adapter patterns](./references/library-adapter-patterns.md).

## Auth Providers

`libs/auth` ships two token verifiers, an access-token provider and a provider chain. Test them directly against
`libs/auth/src/*.spec.ts`; principals are `{ claims, id, roles }`.

- `createDevAuthProvider({ roles })` is pure and synchronous: assert `verifyToken(token)` returns `{ claims: {}, id: token || "dev-user", roles }`, including the empty-token default.
- `createJwtAuthProvider({ secret, audience, issuer, rolesClaim })` needs a test-only HS256 secret or a locally-run JWKS-style key to sign fixture tokens with `jose`'s `SignJWT` — never a real issuer or production secret. Cover: valid token → correct `Principal`, expired/mis-signed token → rejects, missing/malformed roles claim → empty roles, and `email`/`name`/`picture` in `claims` only when the token carries them as strings.
- `createAccessTokenAuthProvider` (RBAC intent): inject `findActiveByHash`, `resolveOwner`, `touchLastUsed` and a `rateLimiter` as `vi.fn()` doubles. Cover: a token without the prefix → `undefined` and no lookup; unknown token or `resolveOwner` → `null` → `USER_UNAUTHENTICATED`; a scope that does not allow the procedure's intent → `USER_UNAUTHORIZED`, before the owner is loaded; over a rate limit → `RATE_LIMIT_EXCEEDED` with `retry-after`; limiter-store and `touchLastUsed` failures still authenticate.
- `createAuthProviderChain`: first principal wins; `undefined` passes the token on; a throw stops the chain.
- Vendor providers are tested in their platform package, not here: Firebase in `platforms/gcp/auth-firebase`, guided by the nested `platforms/gcp/.claude/skills/firebase-auth-tests` skill.

## Configuration

- Test `loadConfigFromEnv` directly for defaults, transforms, nesting, and aggregated errors.
- Stub every environment key involved and restore all stubs.
- Mock filesystem/package metadata boundaries (`getPackageJsonContent`) when testing service-specific config.
- Never read root credentials or secrets.
- Avoid module resets unless testing unavoidable module-level state.

## Completion Criteria

- The suite uses the narrowest correct unit or integration boundary.
- External resources are mocked or explicitly managed and closed.
- Tests are deterministic and independent.
- The package test and typecheck targets pass through Nx.
- `pnpm check:mutations` lists no gap you can close with a test.
- Lint/format and focused coverage pass.
- Public API or setup changes are reflected in package/root documentation.
