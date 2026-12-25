---
title: Stack
description: The technology choices of Gentleman's Stack, why each one was picked, the other options and the cost of each choice.
status: verified
---

# Stack

Gentleman's Stack is an opinionated boilerplate, not a menu. These pages list the choices baked into it, one sub-page per
area. Read the entry before arguing for a different library in a specific project. If you disagree with a choice, raise it here, not as a
per-project override.

Each choice has the same five lines.

- What we chose.
- Why we chose it. This holds only what a repo source states or the code proves. A line that ends with "Maintainer to
  confirm" names the benefit visible in the repo, and the maintainer has not yet confirmed it was the reason.
- Other options. Well-known tools in the same category, named for comparison. They are not a list of tools the team
  tried, unless the line says a source rejected them.
- Trade-off. The real cost or limit in this repo.
- Status. Built, planned or not started. Planned and not started items are in the [roadmap](backlog.md).

The sub-pages:

- [Backend and identity](stack-backend.md): Hono, oRPC, Zod, MongoDB, Redis, the audit log and Better Auth.
- [Web, mobile and email](stack-frontend.md): TanStack, shadcn/ui and Tailwind, Flutter and React Email.
- [Observability and clouds](stack-operations.md): OpenTelemetry, Grafana LGTM, evlog and the cloud-free core.
- [Tooling](stack-tooling.md): Nx and pnpm, Biome, Vitest and Playwright, fallow, generators, images and Fumadocs.

Versions are declared in `pnpm-workspace.yaml` (the catalog) and `package.json`. These pages document what libraries are used and why; don't quote specific versions.

How the pieces fit together is in [architecture](architecture.md). Setup and commands are in the [README](../README.md).

## Stack at a glance

| Layer | Tool | Reason in one line | Status |
| --- | --- | --- | --- |
| Backend | [Hono](stack-backend.md#hono) | Small HTTP server on the standard `Request` and `Response` objects | Built |
| Backend | [oRPC](stack-backend.md#orpc) | One contract feeds the server, the client and the OpenAPI document | Built |
| Backend | [Zod](stack-backend.md#zod) | One schema library for requests, contracts, config and forms | Built |
| Backend | [MongoDB and Mongoose](stack-backend.md#mongodb-and-mongoose) | Default datastore, one repository factory per domain | Built |
| Backend | [Redis](stack-backend.md#redis) | Shared cache, rate-limit store and BullMQ job queue | Built |
| Backend | [Audit log](stack-backend.md#audit-log) | Our own Mongo model, written by middleware, in the change's transaction where it matters | Built |
| Identity | [Better Auth](stack-backend.md#better-auth) | Database-backed sessions that can be revoked, in one IAM service | Built |
| Identity | [Firebase sign-in](stack-backend.md#firebase-sign-in) | Firebase proves who someone is, Better Auth keeps the session; a pinned plugin, not the active method | Built, not active |
| Frontend | [TanStack Start, Router and Query](stack-frontend.md#tanstack-start-router-and-query) | One frontend stack, with typed hooks from the oRPC contract | Built |
| Frontend | [TanStack Form and Table](stack-frontend.md#tanstack-form-and-table) | Schema-driven forms from the Zod schema, one `DataTable` | Built |
| Frontend | [shadcn/ui and Tailwind](stack-frontend.md#shadcnui-and-tailwind) | One component and styling system in `ui-libs/design-system` | Built |
| Mobile | [Flutter](stack-frontend.md#flutter) | One mobile stack, themed from the same tokens as the web | Built |
| Mobile | [Generated Dio clients and secure storage](stack-frontend.md#generated-dio-clients-and-secure-storage) | API clients generated from each service's OpenAPI spec; the token in the Keychain or encrypted storage | Built |
| Observability | [OpenTelemetry and the Collector](stack-operations.md#opentelemetry-and-the-collector) | One instrumentation API, with the backend swappable in the Collector | Built |
| Observability | [Grafana LGTM](stack-operations.md#grafana-lgtm) | Traces, logs and metrics in one local container | Built |
| Observability | [evlog](stack-operations.md#evlog) | Request-scoped structured logs, no `console.log` | Built |
| Email | [React Email](stack-frontend.md#react-email) | Templates are React components, delivery is injected | Built, delivery not wired |
| Tooling | [Nx and pnpm](stack-tooling.md#nx-and-pnpm) | Task graph and caching, one lockfile, one version catalog | Built |
| Tooling | [Biome and ultracite](stack-tooling.md#biome-and-ultracite) | One linter and formatter, run by a git hook | Built |
| Tooling | [Vitest and Playwright](stack-tooling.md#vitest-and-playwright) | One unit test runner, one browser test runner | Built |
| Tooling | [GitHub Actions](stack-tooling.md#github-actions) | Cached pull-request checks, scans and deploys from reusable workflows | Built |
| Tooling | [Fallow](stack-tooling.md#fallow) | Layer and boundary violations fail the check | Built |
| Tooling | [Generators](stack-tooling.md#generators) | New packages are generated, not copied | Built |
| Cloud neutrality | [No cloud provider in the core](stack-operations.md#no-cloud-provider-in-the-core) | Docker is the packaging format, cloud code lives in `platforms/` | Built |
| Images | [Store and website images](stack-tooling.md#store-and-website-images) | One tool, configured per app | Built |
| Brand | [Brand assets from one mark](stack-tooling.md#brand-assets-from-one-mark) | One square mark, every logo and icon generated | Built |
| Docs | [Fumadocs](stack-tooling.md#fumadocs) | This site is built from the Markdown under `docs/` | Built |

## Not yet confirmed

These subsections end their "Why we chose it" line with "Maintainer to confirm". Each names the benefit visible in the repo, not a reason the maintainer has stated.

- [MongoDB and Mongoose](stack-backend.md#mongodb-and-mongoose)
- [Better Auth](stack-backend.md#better-auth)
- [TanStack Start, Router and Query](stack-frontend.md#tanstack-start-router-and-query)
- [TanStack Form and Table](stack-frontend.md#tanstack-form-and-table)
- [shadcn/ui and Tailwind](stack-frontend.md#shadcnui-and-tailwind)
- [Flutter](stack-frontend.md#flutter)
- [Generated Dio clients and secure storage](stack-frontend.md#generated-dio-clients-and-secure-storage)
- [evlog](stack-operations.md#evlog)
- [Biome and ultracite](stack-tooling.md#biome-and-ultracite)
- [Vitest and Playwright](stack-tooling.md#vitest-and-playwright)
- [Fumadocs](stack-tooling.md#fumadocs)

For every other subsection the repo states a reason, but it does not say why the tool beat the other options listed. The
maintainer can add that where it matters, for example Hono over Fastify or Express.
