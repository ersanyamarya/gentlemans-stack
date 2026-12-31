---
title: "Stack: backend and identity"
description: Why the stack uses Hono, oRPC, Zod, MongoDB, Redis, its own audit log and Better Auth, the other options and the cost of each.
status: verified
---

# Stack: backend and identity

The server side of the stack: the HTTP server, the contract layer, schemas, storage, the audit log and identity. Each choice has five lines: what we chose, why, the other options, the trade-off and its status. The [stack page](stack.md) explains what each line may claim.

## Backend

### Hono

- What we chose. Hono (with `@hono/node-server`) is the HTTP server. `libs/server-setup` builds each
  service's app on it and mounts the oRPC handlers, `/openapi.json`, `/docs` and the health route.
- Why we chose it. The repo notes it as small and fast, built on the standard `Request` and `Response` objects, so it
  does not tie the code to one Node runtime. The oRPC handler takes a `Request` and returns a `Response`, and the Hono
  adapter passes `c.req.raw` straight in. Every service also gets Hono's secure headers from the shared server setup.
- Other options. Express (the long-standing Node framework, with its own request and response objects), Fastify (a Node
  framework with a plugin system and built-in schema validation), NestJS (a class and decorator framework).
- Trade-off. oRPC returns an immutable `Response`, so `libs/server-setup` copies it before middleware such as compress
  adds headers.
- Status. Built.

### oRPC

- What we chose. oRPC (`@orpc/contract`, `@orpc/server`, `@orpc/openapi`, `@orpc/zod`, `@orpc/client`,
  `@orpc/tanstack-query`) is the RPC layer. A contract is written once, in a `contracts/<name>-contracts` package. The
  server handler and the web client both come from that contract. The contract is the source of truth, not a side effect
  of writing route handlers.
- Why we chose it. RPC fits our own clients: the web app and the services call procedures with types derived from the
  contract, with no hand-written fetch wrapper and no copy of the API shape. Outside callers get REST and OpenAPI
  instead. The same contracts generate an OpenAPI 3.1 document, served at `/openapi.json`, and Scalar renders it at
  `/docs`. The server also answers `/rpc/*` for oRPC clients and `/api/*` for plain HTTP. Nobody maintains the OpenAPI
  document by hand, and `.meta({ id })` on a Zod schema names its OpenAPI component.
- Other options. Plain REST with a hand-written OpenAPI file (the document is a second source to keep in sync), tRPC
  (typed RPC where the router type is the contract), ts-rest (contracts for REST routes), GraphQL (a query language with a
  schema served from one endpoint).
- Trade-off. `libs/server-setup` runs an OpenAPI schema normalizer over the generated document (shared component schemas, Mongo
  ObjectId properties, response schemas), and mounts such as Better Auth have their documents merged in. Public error
  codes live in `models/app-error-model`, and a public code exists only for a failure the client can act on. Database,
  misconfiguration, output-validation and unknown failures are all `INTERNAL_SERVICE_ERROR` (500, empty `data`), and the log
  holds what went wrong.
- Status. Built.

### Zod

- What we chose. Zod 4 defines request and response shapes, contract schemas and environment configuration.
  `models/*` owns the browser-safe schemas and inferred types. `loadConfigFromEnv(schema)` reads environment variables
  through a schema and uses `.describe()` as the env-key convention, so config is never read from `process.env` inside
  business logic.
- Why we chose it. One schema library is used wherever validation happens, not Zod for API input and something else for
  config. A single schema feeds the TypeScript type, the contract, the OpenAPI document and the form.
- Other options. Valibot (small, modular schemas), ArkType (types written in a TypeScript-like syntax), TypeBox (JSON
  Schema first).
- Trade-off. Form layout hints (`ui.*` over Zod 4 `.meta()`) live in each form's own schema and never in `models/*`, so
  models stay portable to the server and Flutter. A form wraps a model rule instead of sharing the model's schema.
- Status. Built.

### MongoDB and Mongoose

- What we chose. MongoDB is the default datastore, reached through Mongoose. A `domains/*` package is a
  Mongoose schema plus a repository factory function and nothing else. Domains know nothing about HTTP, contracts or
  services, so any service can reuse the entity. Public IDs and dates are serialized at the repository boundary.
- Why we chose it. A domain package holds the collection and its repository, so several services can share one entity.
  Domain tests run on `mongodb-memory-server`, a real MongoDB engine, not a mocked driver. Maintainer to confirm.
- Other options. PostgreSQL through Drizzle or Prisma (relational), the plain `mongodb` driver without an ODM (no
  schemas or models), MongoDB through Prisma.
- Trade-off. Every service shares one `gentlemans-stack` database and one `MONGO_URI`, so a domain owns collections, not
  a database. Better Auth uses transactions, so local Mongo runs as a single-node replica set. Stored records
  change through migrations, a deploy step of each service with a small runner of our own
  ([mongodb-connector](../connectors/mongodb-connector/README.md#migrations)): `migrate-mongo` looks for a lock and then writes one, so two
  runs can both start, and it loads step files from a folder, which a bundled service does not have. A backup guide is not started.
- Status. Built. Backups are in the roadmap.

### Redis

- What we chose. Redis, through ioredis, is the shared cache and the shared rate-limit store.
  `libs/cache` splits behavior from storage: `CacheStore` owns JSON serialization, cache-aside loading, key validation,
  invalidation tags and hit and miss stats, while a `CacheProvider` only stores strings and applies TTLs.
  `libs/rate-limit` has the same shape. `connectors/redis-connector` owns the connection, and providers get an
  already-connected client, so they never own the connector lifecycle.
- Why we chose it. Process-local memory is for tests, development and caches that are meant to stay local. Redis is the
  shared adapter when several processes must see the same entries or counters. TTLs are milliseconds across the public
  contract, which Redis maps to `SET ... PX`, and namespace cleanup uses incremental `SCAN` plus batched `UNLINK`, never
  the blocking `KEYS`.
- Other options. Memcached (cache only, no data structures), Valkey (a Redis-compatible fork), the in-memory provider the
  repo ships, and the MongoDB rate-limit store the repo ships in `connectors/mongodb-connector`.
- Trade-off. It adds one more service to run (`LOCAL_INFRA` starts it locally). Memory providers lose their state on
  restart and are not shared between processes. Cache tags in `todo-service` are per service, because contract metadata
  is static, so a write clears every workspace's cached list.
- Status. Built for the cache, the shared rate-limit store and background jobs. `connectors/queue-connector` wraps BullMQ,
  and iam-service sends its account mails through it. A queue needs a Redis that never evicts keys and a user allowed to
  run `INFO`. Scheduled jobs are not built.

### Audit log

- What we chose. An audit model of our own in `domains/audit-domain`, recorded by `createAuditMiddleware`. A procedure
  declares `.meta({ intent, audit })`. Action names (what happened) stay separate from intents (a permission to
  attempt), so `member:invite` covers invite and revoke.
- Why we chose it. `evlog/audit` was rejected. evlog drains are fire-and-forget and cannot take a Mongo session, so a row
  could neither join a transaction nor be guaranteed. It also lacks `workspaceId`, `service`, `spanId` and a per-action
  field allow-list. evlog is reused for types and `auditDiff` only. Role changes, removals and invite accepts write
  their row inside the change's transaction through an optional `audit` hook, so the row commits or aborts with it.
- Other options. `evlog/audit` (rejected, as above), an external audit service, database change streams.
- Trade-off. The middleware records success, denied and failed outcomes, and a write failure is logged while the request
  continues. Account events (sign-in, password, two-factor, passkey, session, deletion) are best effort and carry no
  `workspaceId`. Reads are not audited. `audit:read` (owner and admin) guards the Activity tab, and `traceId`, `spanId`
  and `ip` stay out of its output.
- Status. Built.

## Identity

### Better Auth

- What we chose. Better Auth (with `@better-auth/passkey`) runs in one IAM service, `services/iam-service`.
  It uses database-backed cookie sessions (httpOnly, prefixed), the `admin` plugin for the application-wide role, the
  `bearer` plugin for non-browser clients, two-factor (TOTP), passkeys, sign-in and account linking with Google, Apple,
  GitHub and Discord (each on only when its settings are set) and `deleteUser` for the account page. Workspaces, members and per-workspace roles are
  this app's own data in `workspace-domain`, not Better Auth's organization plugin, which the roadmap rules out.
  Authorization inside a workspace is intent-based: a contract declares an `intent`, and one `ROLE_INTENTS` table maps
  roles to intents.
- Why we chose it. Opaque sessions can be revoked, with bearer requests ending at once and cookie requests after the
  cookie cache. Identity and access live in one place. Services learn the caller through `createIamSessionAuthProvider`,
  which asks IAM for the session and caches the answer briefly. The core does not depend on the vendor: `libs/auth`
  defines a small `AuthProvider` contract and a `requireRole(...roles)` middleware that depends only on it. Providers
  compose with `createAuthProviderChain`, and vendor providers live in `platforms/`, for example Firebase in
  `platforms/gcp/auth-firebase`. Maintainer to confirm.
- Other options. Auth.js, Keycloak (a separate identity server), hosted services such as Clerk, Auth0 or Firebase
  Authentication.
- Trade-off. Only IAM writes Better Auth's collections, and `pnpm check:iam-boundary` enforces it. Better Auth's
  collections have no model or Mongoose schema. The shared Mongo user can still read them until production sets
  `IAM_SERVICE_AUTH_DATABASE_NAME` and gives the other services a Mongo user with no access to that database. A
  browser's own `get-session` call can show a banned or revoked session for up to 300 seconds (the cookie cache). JWT for
  service-to-service calls is a later, optional step: it would verify locally, but a revoked session stays valid until
  the token expires.
- Status. Built. The JWT step and `todo-mobile` login are built.

### Firebase sign-in

- What we chose. The `better-auth-firebase-auth` plugin, pinned to 2.2.4 in the catalog, with `firebase-admin`. Firebase proves
  who someone is with an ID token. Better Auth keeps the user, the session and the roles, as in the section above. Only email,
  Google and Apple tokens with a verified email become a session. The code is in `services/iam-service/src/lib/sign-in/firebase/`.
- Why we chose it. The user chose Firebase for cross-platform Flutter apps, so one codebase serves iOS, Android and web.
- Status. Built. A project picks it with `init-project --identity=firebase`; Better Auth sign-in is the default. Setup, the
  emulator and the operator steps are in the [iam-service README](../services/iam-service/README.md#firebase-sign-in).
- The risk. The plugin has one main maintainer and few users, and it sits in the sign-in path. So the version is pinned, and
  an update is made by hand: read the source diff, then run the emulator specs.
- The fallback. If the plugin is abandoned or breaks, replace it with a small Better Auth plugin of our own. Keep the same
  paths (`/firebase-auth/sign-in-with-email`, `/firebase-auth/sign-in-with-google`) and the same `account` rows (`providerId`
  `firebase`, `accountId` the Firebase uid). The app and the data do not change.
