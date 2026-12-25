---
name: library-adapter-tests
description: "Write, audit, debug, or improve Vitest tests for this repo's shared libraries and infrastructure adapters. Use for pure utilities, configuration loaders (libs/configuration), connectors (connectors/*), request-logger, error normalization (libs/app-errors), or libs/auth's providers (JWT, dev, access token, provider chain); not service handlers or Mongoose domain repositories."
argument-hint: "Describe the shared library or adapter behavior to test"
---

# Library and Adapter Tests

Service handlers, auth middleware wiring and Hono transport belong to `service-handler-tests`; Mongoose repositories under
`domains/*` to `domain-repository-tests`.

| Subject | Boundary |
| --- | --- |
| Pure function, schema transform, error mapper | Direct unit test |
| Consumer of an injected adapter | `createDependencyDouble<T>()`; never a memory server |
| `libs/configuration`'s `loadConfigFromEnv` | Stub the environment and `getPackageJsonContent` |
| `libs/request-logger` | Double of the underlying structural logger |
| `connectors/mongodb-connector` | Ephemeral MongoDB, only for connection and lifecycle behavior |
| `connectors/smtp-email-connector` | Mock `nodemailer.createTransport`, or a local test SMTP server; never send real mail |

Check `@gentlemans-stack/test-support` before writing a fixture or double; keep adapter-specific setup in the owning suite.
An integration suite never falls back to a developer or production service.

## Auth providers (`libs/auth`, and `libs/auth-iam` for the IAM session provider)

Copy the shape of the `*.spec.ts` beside each provider. Principals are `{ claims, id, roles }`.

- `createDevAuthProvider({ roles })` is synchronous: `verifyToken(token)` returns the token as `id`, `dev-user` when empty.
- `createJwtAuthProvider(config)`: sign fixtures with `jose`'s `SignJWT` and a test-only key. Cover valid, expired and
  mis-signed tokens, a missing or malformed roles claim (empty roles), and `email`/`name`/`picture` in `claims` only when the
  token carries them as strings.
- `createAccessTokenAuthProvider`: double `findActiveByHash`, `resolveOwner`, `touchLastUsed` and `rateLimiter`. Cover a
  token without the prefix (`undefined`, no lookup), an unknown token or `null` owner (`USER_UNAUTHENTICATED`), a scope that
  does not allow the intent (`USER_UNAUTHORIZED`, before the owner is loaded), a refused limit (`RATE_LIMIT_EXCEEDED` with
  `retry-after`), and limiter-store and `touchLastUsed` failures still authenticating.
- `createAuthProviderChain`: the first principal wins, `undefined` passes on, a throw stops the chain.
- Vendor providers are tested in their platform package (`platforms/gcp/auth-firebase`, with the nested
  `platforms/gcp/.claude/skills/firebase-auth-tests` skill).

Finish with the package's `test` and `typecheck` targets through `pnpm nx`, and `pnpm check:mutations`.
