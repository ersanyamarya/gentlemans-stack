# Changelog

What each release of the stack contains, newest first; the text under a version is the body of its GitHub release page. The
format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Every publishable package keeps its own
`CHANGELOG.md` and is published only when it has an entry for the release version (see [docs/ci-cd.md](docs/ci-cd.md#releasing)).

## Unreleased

### Added

- A new project picks its sign-in method: `init-project --identity=better-auth` (the default) or `--identity=firebase`, and keeps only that one. See [identity](docs/identity.md).
- Firebase sign-in with email, Google and Apple, on the same Better Auth sessions, workspaces and roles.
- `apps/todo-mobile` can run with Firebase sign-in on iOS, Android and the web. In a Firebase project it replaces `todo-ui`.

### Changed

- Accepting an invite now requires a verified email address. With Better Auth, invites therefore need working mail.

- IAM sessions and intent guards moved to a new package. Import `createIamSessionAuthProvider` and `createRequireIntent` from `@gentlemans-stack/auth-iam`.
- `createAuthenticateMiddleware` no longer counts failures itself. Pass `{ onFailure }` to keep the `auth.failures` metric.
- Dependencies updated, including `fallow` 4 and `nodemailer` 11. `pnpm check:layers` now runs `fallow architecture --only-rules boundaries`.
- The local OpenTelemetry Collector batches in the exporter; its `batch` processor is deprecated.
- Local MongoDB is 8.0. An existing volume keeps its data and its 7.0 compatibility level.

## 1.2.0 (2026-12-22)

### Added

- `brand-assets` is now also a library: `@gentlemans-stack/brand-assets/kit` loads the brand, renders HTML to PNG, recolours the mark and draws cards from your own scripts.
- A `cards` target in `brand.targets.json` draws any number of images with a built-in `text` or `phones` layout, or with a layout module of your own.

### Changed

- `scripts/` is grouped by purpose (`checks/`, `release/`, `docker/`, `project/`, `flutter/`, `agent-hooks/`), and the docs site has a page built from each script's header comment. A project that syncs from the stack has to update paths that point at the old flat folder.
- Releases publish to npm with trusted publishing instead of an `NPM_TOKEN`.

## 1.1.0 (2026-12-19)

First tagged release of the stack.

### Added

- Sign-in and workspaces: IAM on Better Auth with sessions, two-factor and passkeys, and workspaces with intent-based roles and invitations.
- An append-only audit log and the Activity tab in `todo-ui`.
- Fixed-window rate limits driven by contract metadata, with memory, Redis and MongoDB stores.
- OpenTelemetry traces and metrics over OTLP to a local Collector and Grafana.
- Schema-driven forms, design tokens for web and Flutter from one `tokens.json`, and Nx generators for models, contracts, domains, services, web apps and mobile apps.
- `todo-mobile`: email and password sign-in against IAM, then workspaces and read-only todos.
- CI that runs `pnpm verify`, the affected tests, the `todo-ui` e2e, the Flutter checks and `trail check`, with supply-chain checks, size, Lighthouse and axe budgets, a Content-Security-Policy, approval-gated Cloud Run deploys and the docs site.
- `@gentlemans-stack/brand-assets`: brand files, store cards, favicons and Flutter icons from a mark and the design tokens. It is the only package published to npm in this release; the other packages share the version and have no changelog entry.
- Releases: one `v*` tag publishes the packages that have a changelog entry and creates this page, and git hooks check docs, workflows and release tags and run `pnpm verify` and the affected tests before a push.
