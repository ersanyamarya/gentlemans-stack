---
title: Roadmap
description: The roadmap of Gentleman's Stack, with what is built, what is planned and what is not started.
---

# Roadmap

Every item heading ends in a status marker: `(built)`, `(planned)` or `(not started)`. Shipped capabilities sit under
Built, one line and a link each. When a planned item ships, delete its entry, add a line under Built, and record only
what is non-obvious in [learnings.md](learnings.md) or `.trail/learnings`. Finished plans are not kept: git history has
them. Only work that belongs to this repository is listed. Each item still needs a short written proposal before work
starts.

## Built

### Identity on Better Auth (built)

IAM runs Better Auth with sessions, two-factor and passkeys behind `/api/auth`: [services/iam-service](../services/iam-service/README.md).

### Workspaces with roles (built)

Workspaces, members, intent-based roles and invitations, served by IAM: [domains/workspace-domain](../domains/workspace-domain/README.md).

### Audit log and Activity tab (built)

An append-only audit log that the Activity tab in `todo-ui` reads: [domains/audit-domain](../domains/audit-domain/README.md).

### Email delivery (built)

Password reset and email verification mails over SMTP, with the pages they open in `todo-ui`: [services/iam-service](../services/iam-service/README.md).

### Idempotency keys (built)

A retried `todo.create` with the same `Idempotency-Key` replays the first response: [libs/idempotency](../libs/idempotency/README.md).

### Rate limits (built)

Fixed-window limits driven by contract metadata, with memory, Redis and MongoDB stores: [libs/rate-limit](../libs/rate-limit/README.md).

### Observability (built)

OpenTelemetry traces and metrics over OTLP to a local Collector and Grafana: [libs/observability](../libs/observability/README.md).

### Frontend error reporting (built)

Browser errors as OTLP log records, an Errors dashboard and alerts, and source map decoding:
[docs/observability.md](observability.md#errors). Not built: issue grouping, server-render errors and the Flutter app.

### Schema-driven forms (built)

A Zod schema annotated with `ui.*` renders a whole form: [ui-libs/design-system](../ui-libs/design-system/README.md).

### Design tokens for web and Flutter (built)

One `tokens.json` generates the web CSS, the email colors and every Flutter app's theme: [ui-libs/design-tokens](../ui-libs/design-tokens/README.md).

### Generators (built)

Nx generators scaffold models, contracts, domains, services, web apps and mobile apps: [AGENTS.md](../AGENTS.md).

### Login in todo-mobile (built)

Email and password sign-in against IAM with a bearer token, then workspaces and read-only todos through clients generated from the services' OpenAPI specs: [apps/todo-mobile](../apps/todo-mobile/README.md).

### Security headers on APIs (built)

Every service gets Hono's secure headers from the shared server setup: [libs/server-setup](../libs/server-setup/src/lib/service-server.ts).

### CI and caching (built)

Pull requests run `pnpm verify`, the affected tests, a mutation check of the changed lines, the todo-ui e2e, Flutter checks and `trail check`, with the pnpm store and the Nx cache restored from GitHub Actions cache: [docs/ci-cd.md](ci-cd.md).

### Supply-chain checks (built)

gitleaks, `pnpm audit` and Dependabot for the pnpm catalog and GitHub Actions: [docs/ci-cd.md](ci-cd.md).

### Performance and accessibility budgets (built)

A gzip size budget, Lighthouse scores and an axe scan on todo-ui: [apps/todo-ui](../apps/todo-ui/README.md).

### Content-Security-Policy on todo-ui (built)

A per-request nonce policy and the security headers on the server render: [apps/todo-ui](../apps/todo-ui/README.md).

### Cloud Run deploys from GitHub (built)

A manual, approval-gated workflow with Workload Identity Federation and a commit-tagged image: [platforms/gcp/cloud-run](../platforms/gcp/cloud-run/README.md).

### Docs site (built)

The static site at gentlemans-stack.sanyamarya.com, with status badges on roadmap headings and a notice on draft pages: [apps/docs](../apps/docs/README.md).

## CI follow-ups (planned)

- **Shorter runs.** Warm runs are not faster than cold ones for `verify` and `e2e` ([ci-cd.md](ci-cd.md#timings)). Find which
  tasks Nx does not cache (the builds, `ultracite check`) and cache them, or split `pnpm verify` into parallel jobs.
- **Install less in jobs that need little.** `pnpm install --frozen-lockfile` links every workspace package, so even the
  publish job installs dependencies it never uses. Add a filter input to `.github/actions/setup`
  (`--filter "<package>..."`), or run the jobs in a custom container image with the toolchain and dependencies baked in
  instead of the base Ubuntu runner.
- **Check release readiness on pull requests.** `scripts/release/release-plan.mjs` already runs on a tag and in the pre-push hook. A
  job that runs it for `v<root version>` when a pull request changes a version or a changelog would catch a bad bump before it
  is tagged. Add it after the first release, when the root and package versions agree.
- **Warn about a forgotten changelog entry.** When two or more packages are published, warn when a skipped package has file
  changes since the previous `v*` tag. With one package, a forgotten entry already fails the plan.
- **A non-Google deploy workflow.** [deploy-fly.md](deploy-fly.md) is an example guide only, not a supported target.

## Packaging (not started)

- **Publish the libs.** Publish `@gentlemans-stack/*` to npm and replace `sync-from-stack` with versioned dependencies.
  This also decides whether `design-tokens` and the web and mobile UI kits become standalone packages.
- **A `gentlemans-stack` CLI** (init, add, update, doctor) that wraps the Nx generators and replaces the shell installer.
  A `create-` wrapper would only download the stack and call `scripts/project/init-project.mjs`, which the README one-liner
  already runs through `tiged`; wait until that one-liner has been used on a real project.
- **More clouds.** `platforms/aws` and `platforms/azure`, and more `--deploy` targets. Only `platforms/gcp` exists.

## IAM follow-ups

### One identity story: Better Auth or Firebase (not started)

The stack ships two ways to sign people in, and they do not share a contract. This is the roadmap item to make them one, or to
let a project choose.

- **Better Auth** runs in `services/iam-service`: sessions, workspaces and intent-based roles. Other services resolve callers
  through `createIamSessionAuthProvider` (`--auth=iam`) and check roles with `createRequireIntent` ([identity.md](identity.md)).
- **Firebase** is `platforms/gcp/auth-firebase`, an admin-SDK provider added by `--platform=gcp`. It verifies ID tokens and knows
  nothing about workspaces or roles.
- **The projects built on the stack went three ways.** squadcred verifies Firebase ID tokens with its own provider (the JWT
  provider against Google's keys) and its own roles. mqtizer5 uses the `auth-firebase` package and its own roles. DeskMate keeps a
  frozen copy of `libs/auth` with no Firebase or IAM, and pairs phones by PIN.
- **Where it hurts.** `libs/auth` mixes the contract (`AuthProvider`, `Principal`) with IAM-shaped parts: `createRequireIntent`,
  the `not_a_member` cause every project's `UnauthorizedReason` must list, the IAM session provider, and a dependency on
  `libs/observability`. `libs/server-setup` imports `libs/auth`, so a project that never uses IAM still compiles all of it.
  Every Firebase project writes its own workspace and role code, and [identity.md](identity.md) describes only the Better Auth path.
- **Options for the proposal.**
  1. Split `libs/auth` first, whichever way follows: a core with the provider contract and the principal, and optional packages
     for IAM sessions and intent guards (`auth-iam`) and for Firebase (`auth-firebase`), so a project syncs only what it uses and
     the core needs no `not_a_member` or observability.
  2. Unify: one membership and role model behind the same contract, with Better Auth and Firebase as two providers of it, so a
     handler's role checks are written once. Firebase would need a workspace store the stack owns.
  3. Choose: an `--identity=better-auth|firebase|none` choice in `init-project` and the generators that picks the providers, the
     libraries to sync and the docs, with each choice complete on its own.
- **Done when** a new project picks its identity at creation and compiles with only that choice, `identity.md` covers both, and
  squadcred, mqtizer5 and DeskMate can run on the stack's packages instead of their own copies.

### Known gaps from the IAM security review (planned)

- The shared Mongo user can still read Better Auth's collections until production sets `IAM_SERVICE_AUTH_DATABASE_NAME` and
  gives the other services a Mongo user with no access to that database. The option and the boundary check
  (`pnpm check:iam-boundary`) exist; the production users do not.
- A browser's own `get-session` call can still show a banned or revoked session for up to
  `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` (300). Every service call is fresh: services ask IAM with
  `disableCookieCache`, and todo-service then trusts the answer for `TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS` (60 s).

### Workspaces follow-ups (not started)

- Invites: send the invite by mail instead of a link to copy, and require a verified email on accept.
- Cache tags in todo-service are per service (`todo`), because contract meta is static; a write clears every
  workspace's cached list.

### JWT for service-to-service (not started)

- Add Better Auth's `jwt` plugin, with `/api/auth/jwks` and `definePayload` emitting `sub`, `email`, `name`, `picture`
  and `roles: string[]` split from the admin role, plus `issuer`, `audience` and a short `expirationTime`.
- Services switch to `createJwtAuthProvider({ audience, issuer, jwksUrl })` from `libs/auth/src/jwt-auth-provider.ts`.
- Trade-off: local verification with no IAM call per request, but a revoked session or changed role stays valid until
  `exp`. Keep the TTL short (around 15 minutes) and check the session for sensitive actions.

### Not planned

- A same-site proxy or an in-memory bearer in todo-ui for todo-service calls (removed; write your own middleware).
- Dashboard pages beyond Todos, Account and Admin; the layout only makes them one-file additions.
- Better Auth's organization plugin (ruled out), and models or Mongoose schemas for Better Auth's collections.
- Magic links and SSO providers, custom roles and permissions.
- A Cloud Run deploy config for iam-service.
- Swapping Better Auth's limiter to `libs/rate-limit` storage.

## Parallel worktrees (not started)

Two worktrees cannot run the app at once: a new one has no `.env`, and both use ports 4200, 33001 and 33002 and one database.
Playwright reuses a server that is already running, so end-to-end tests in one can pass against the other's code. CI is not
affected. Build it when running several agents that each need the app is normal: give each worktree its own `.env`, ports and
database.

## todo-mobile follow-ups (not started)

Left over from [apps/todo-mobile](../apps/todo-mobile/README.md), most important first:

- Check on an Android emulator or device (only the debug APK build was checked), and run the `capture` target once.
- Create, complete and delete todos, and create a workspace.
- Two-factor sign-in, password reset and email verification.
- GitHub and Discord sign-in, which need a browser round trip and a deep link back into the app.
- Production base URLs, flavors and release signing.

## Production-readiness gaps

Found in a review of what a production SaaS needs beyond what the stack has. Most important first.

### Backend (not started)

- **Retries for account mails.** A reset or verification mail is sent once; a failed one is only logged. Moving them onto
  the background jobs below gives them retries.
- **Data migrations and backups.** A versioned migration path beyond Mongoose index creation on boot, and a backup and restore guide.
- **Optimistic concurrency** on mutating endpoints, so two edits to one record cannot silently overwrite each other.
- **Idempotency beyond todo create.** A MongoDB store for services without Redis, and wiring in the generators.
- **Billing** (optional add-on). Plans, subscriptions, usage limits and a Stripe webhook receiver.

### Background jobs with BullMQ on Redis (planned)

Not built yet, and BullMQ is not a dependency. Redis already serves the cache and the shared rate-limit store. The plan
adds a queue connector and a worker entry so emails, cleanup and webhooks run with retries and schedules. It needs a
short proposal first: the connector, job contracts, and how a trace continues from the request into the job.

### Frontend (not started)

- **Notifications and file upload** with a storage connector, for products that need them.

### Later (not started)

Feature flags, an API versioning and deprecation policy, outbound webhooks and search.

## Docs site follow-ups (planned)

- The "Maintainer to confirm" reasons in the `docs/stack-*.md` pages. Only the maintainer can give them.
- Browser checks for reduced motion, no JavaScript, Firefox and Safari.
- The generated docs site does not copy `docs/diagrams`: images use the GitHub URL, or become alt text without `--repo`.
- `docs-lint` only checks the pages a site lists in `apps/*/site-pages.json` under `docs/`, so a generated site with another `docsPath` goes unchecked.
