# Opinions

`gentlemans-stack` is an opinionated boilerplate, not a menu. These are the choices baked in and
the reasoning behind each — read this before arguing for a different library in a specific
project; if you disagree with one of these, that's a conversation to have here, not a
per-project override.

## Monorepo: Nx + pnpm workspaces

- Nx (`23.2.0`) owns the task graph, caching, and code generation. Every task — build, test,
  lint, typecheck, serve — runs through `nx`/`nx run-many`/`nx affected`, never the underlying
  tool directly. This is what makes `nx affected` meaningful in CI and keeps caching correct.
- pnpm is the only package manager. No npm, no yarn — a single lockfile format, no ambiguity
  about which one is authoritative.
- **Every dependency version is pinned exactly once**, in `pnpm-workspace.yaml`'s `catalog:`
  block. Every `package.json` in the workspace (including the root) references it as
  `"catalog:"`, never a raw version string. Bumping a version is a one-line change in one file;
  it never requires hunting across packages. The root `package.json` also mirrors every catalog
  entry actually in use, so the whole dependency surface is visible from a single file without
  grepping the workspace.
- Flat, layer-based top-level layout — `models/` (portable schemas), `contracts/` (public APIs),
  `libs/` (foundation), `connectors/` (infrastructure adapters), `domains/` (reusable data access),
  `platforms/<cloud>/` (cloud-specific add-ons), `services/` (composition roots), `apps/` (frontends), `ui-libs/`,
  `tools/`, `scripts/` — not a bounded-context folder per feature. Contract↔service is 1:1; domain↔service
  is many-to-many. Nesting a domain inside one feature's folder bakes in a false 1:1 assumption
  the moment a second service needs that domain.

## Backend: Hono + oRPC, contract-first

- **Hono** is the HTTP server. Small, fast, standard `Request`/`Response`-based — no framework
  lock-in to a specific Node runtime.
- **oRPC** (`@orpc/contract` + `@orpc/server` + `@orpc/openapi` + `@orpc/zod`) is the RPC layer.
  Contracts are written once, in a dedicated `contracts/<name>-contracts` package, and both the server
  handler and the client (via `@orpc/tanstack-query`) are generated from the same contract. This
  is deliberately contract-first: the contract is the source of truth, not a side effect of
  writing route handlers.
- OpenAPI docs are a byproduct of the contract, not hand-maintained.
- `models/*` owns browser-safe Zod schemas and inferred types. `libs/contract-kit` owns reusable
  contract conventions; concrete contracts compose both without importing backend runtimes.
- **No classes.** Persistence and domain logic use factory functions
  (`getXModel`, `createXDomainRepository`), not classes with constructors and `this`. Consistency
  over ceremony.

## Validation & config: Zod is the single source of truth

- **Zod** (v4) defines request/response shapes, contract schemas, and environment configuration.
  One schema library, used everywhere validation happens — not Zod for API input and something
  else for config.
- `loadConfigFromEnv(schema)` reads environment variables through a Zod schema, using
  `.describe()` as the env-key convention. Config is never read from `process.env` ad hoc inside
  business logic.
- `.meta({ id })` on schemas is how OpenAPI component names are derived — schema authors don't
  hand-write OpenAPI definitions.

## Persistence: MongoDB via Mongoose

- MongoDB is the default datastore, accessed through Mongoose. A `domains/*` package is a
  Mongoose schema plus a repository factory function — nothing else. Domains don't know about
  HTTP, contracts, or services; they're reusable by any service that needs that entity.
- Integration tests against domains use `mongodb-memory-server` — a real MongoDB engine in tests,
  not a mocked driver.

## Caching: one store contract, swappable providers

- `libs/cache` separates cache behavior from storage mechanics. `CacheStore` owns JSON
  serialization, cache-aside loading, key validation, invalidation tags, and hit/miss stats;
  `CacheProvider` implementations only store strings and apply TTL/key operations.
- In-memory caching is process-local and intended for tests, development, or intentionally local
  caches. Redis is the shared-cache adapter and receives an already-connected ioredis client from
  `connectors/redis-connector`; providers never own connector lifecycle.
- TTLs are milliseconds across the public contract. Redis translates them to `SET ... PX`, and
  namespace cleanup uses incremental `SCAN` plus batched `UNLINK`, never blocking `KEYS`.

## Auth: a pluggable contract, not a vendor

- `libs/auth` defines a small `AuthProvider` contract (`verifyToken(token, { context, procedure }) →
  Principal | undefined`) and a `requireRole(...roles)` oRPC middleware that depends only on that contract.
  `Principal<TClaims>` is `{ claims, id, roles }`: the service types `claims`, so the lib never knows a product's user shape.
- Providers compose with `createAuthProviderChain`: returning `undefined` passes a token on, throwing rejects it. The generic
  `createAccessTokenAuthProvider` (opaque, hashed personal access tokens with per-token rate limits and intent scopes) sits in
  front of the identity provider. RBAC policy (which roles grant which intents) stays in each product.
- `JwtAuthProvider` (via **jose**) is the one real, working adapter — it verifies a standard
  signed JWT (HS256/RS256, configurable issuer/audience/secret-or-JWKS-url), which means any
  token issuer that speaks JWT (self-rolled, Auth0, Clerk, Cognito, Firebase) works against it.
  `libs/auth` itself ships no vendor adapter; vendor providers live in `platforms/` (Firebase: `platforms/gcp/auth-firebase`).
- `DevAuthProvider` is the generated default for new services — permissive, local/test-friendly.
  Swapping to `JwtAuthProvider` is a one-line change once a project is ready for real auth; the
  generator never forces that decision up front.

## No cloud provider in the core

This is the least negotiable opinion in the stack: **the core assumes no cloud host.** `models/`, `libs/`,
`connectors/`, `contracts/` and `domains/` never name GCP, Firebase, AWS or a deploy target. Docker is the
packaging format (it's portable), and the generators wire `docker:build` + `docker:run` only.

Code that only makes sense on one cloud lives in `platforms/<cloud>/<package>` (today `platforms/gcp/auth-firebase` and the
Cloud Run deploy scripts in `platforms/gcp/cloud-run`, which push and deploy the image `docker:build` produced).
A platform package builds on the core's seams (an `AuthProvider`, say) and is opted into by a service or app; nothing in
the core imports it. The `platforms` zone in `.fallowrc.json` enforces that, and `boundary-violation` is an `error`, so
`fallow architecture --boundaries` fails on a core → platform import. Products that never pick that cloud never load its
SDKs: a platform package keeps each vendor SDK behind its own subpath export, and a service's deploy bundle only
retains what it imports.

## Frontend: TanStack, end to end

- **TanStack Start** (SSR) + **TanStack Router** + **TanStack Query** is the only frontend stack.
  No Next.js, no Remix, no React Router standalone.
- API calls from the frontend go through `@orpc/tanstack-query`, which derives typed
  query/mutation hooks directly from the same oRPC contract the backend implements — the
  frontend never hand-writes a fetch wrapper or duplicates the API shape.
- **Tailwind CSS v4** (CSS-first config, no `tailwind.config.js`) is the only styling approach.
- **shadcn/ui** + **radix-ui** + **class-variance-authority** is the only component
  primitive/variant system. Components are generated via the shadcn CLI/skill into
  `ui-libs/design-system`, not hand-copied from elsewhere.
- **`@inlang/paraglide-js`** is the only i18n/locale-routing mechanism.

## Mobile: Flutter, themed from the same tokens as the web

- **Flutter** is the only mobile stack, one app per `apps/<name>` generated by
  `nx-plugin:mobile-app`. It is an Nx project through `project.json` (targets wrap the Flutter CLI),
  not a pnpm package, so every task still runs through `nx`.
- **`ui-libs/design-tokens/src/tokens.json` is the only place colors, radii, fonts and motion are
  defined.** `generate.mjs` writes the web `tokens.css` and each Flutter app's `app_tokens.g.dart`
  (plus bundled fonts); `generate-check` fails on drift. Web and phone cannot disagree because
  neither hand-writes a value.
- Every app gets the same Nx target set. The superset, opt-ins and per-platform builds are in
  [flutter-targets.md](flutter-targets.md).
- The tokens are shown, not just defined: `/design` in `apps/todo-ui`, the Design tokens screen in
  each mobile app, and the generated `docs/design-tokens.md`.

## Email: a first-class capability, not an afterthought

- `libs/email`'s `sendEmail(sender, { to, subject, template, props })` renders a **React Email**
  component and delegates delivery to an injected, structurally typed sender. It does not depend
  on a connector or prescribe delivery metadata.
- `connectors/smtp-email-connector` is the default delivery adapter. Its client satisfies the
  `EmailSender` shape without either package importing the other, and plain SMTP keeps mail-host
  choice open (Postfix, Mailgun/SES/Postmark SMTP endpoints, or a local dev mailbox).
- `apps/email-templates` is the design-time authoring/preview workspace (react-email's own dev
  server) where templates actually live. `libs/email` takes a rendered component as input; it
  never hardcodes a template list.

## Logging: evlog, request-scoped, structured

- **evlog** is the only logging library. Logging is request-scoped and structured — no
  `console.log`, no ad hoc string logs.

## Errors: portable semantics, backend diagnostics

- `models/app-error-model` defines stable public codes, metadata schemas, descriptions, names, and
  numeric statuses. `libs/contract-kit/errors` derives oRPC/OpenAPI declarations from it.
- `libs/app-errors` is backend-only: it constructs exceptions, classifies runtime failures, and
  retains private diagnostics. Infrastructure details map to a generic public service error.
- A public code exists only for a failure the client can act on. Database, misconfiguration, output-validation and
  unknown failures are all `INTERNAL_SERVICE_ERROR` (500, empty `data`); what went wrong is in the log, not the response.

## Tooling: Biome + ultracite, lefthook, Vitest only

- **Biome** (with the **ultracite** preset) is the only linter/formatter. No ESLint, no Prettier.
- **lefthook** runs git hooks (currently pre-commit); hooks are fast and run through installed
  tooling, not hand-rolled shell.
- **Vitest** is the only test runner — no Jest, anywhere, for any package type.
- Scripts are Node (`.mjs`) or root `package.json` one-liners backed by an installed dependency
  (e.g. `rimraf` for cleanup). No bash scripts in this repository — if a script needs shell
  logic, that's a signal to reach for an installed dependency or stdlib instead (see
  [CLAUDE.md](../CLAUDE.md)'s implementation principles).
- **Fallow** checks dependency layering and architecture boundaries (`.fallowrc.json`) matching the
  `libs/` → `domains/` → `services/`/`apps/` layering, with `platforms/` reachable only from `services/` and `apps/`.
  Boundary violations are errors (`fallow architecture --boundaries` exits non-zero); the other findings stay advisory.

## Generators are the primary interface for new code

`tools/nx-plugin` ships `model`, `contract`, `domain`, `deployable-service`, and `deployable-web-app`
generators. New models, contracts, domains, and services are meant to be generated, not hand-copy-pasted
from an existing one — the generators are what keep every package's shape consistent as the
workspace grows. The Todo example (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`,
`services/todo-service`, `apps/todo-ui`) exists specifically as the thing to point a generator at
and diff against, not as product code.
