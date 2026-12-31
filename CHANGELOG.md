# Changelog

What each release of the stack contains, newest first; the text under a version is the body of its GitHub release page. The
format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Every publishable package keeps its own
`CHANGELOG.md`, and every one is published at the release version, with or
without an entry there (see [docs/ci-cd.md](docs/ci-cd.md#releasing)).

## 1.5.0 (2026-12-31)

One command now makes a web product on the published packages: sign-in, workspaces and an admin area, ready to deploy. A short prompt and a public skill let a coding agent do the same. The app product is coming.

### Breaking changes and migration

- `init-project` now makes a web product: the shared code comes from npm and Flutter is left out. `--skip-mobile` is gone.
- `workspaces.update` requires `version`. An edit made on an old version is refused with the cause `version_outdated`.
- Idempotency keys for todos moved from Redis to MongoDB, so old keys are forgotten. Calls with a key need a replica set.
- `iam-service` refuses settings that weaken sign-in in production, and treats an unset `NODE_ENV` as production.
- Invitation links carry the token after `#`. Links made before this release no longer work.
- `todos.list` returns a page, `{ items, nextCursor? }`, newest first, instead of every todo as an array, oldest first. It takes `cursor` and `limit` (50, at most 100). The Flutter client is generated again.
- New limits refuse long input: a todo title takes 500 characters, a name 100, a picture address 2048 (`TEXT_TOO_LONG`) and a request body 1 MiB (status 413; `maxBodyBytes` changes it).
- A rate-limited session check is an error now, not a signed-out visitor. IAM allows 300 checks per minute for each session.
- MongoDB calls stop waiting: 5 seconds for a server or a free connection, 30 for an answer. Raise them in the connector's options for slow queries.

### Added

- `init-project`: `--product web`, `--workspace-name`, `--no-sign-in`, and a `--drop-example` that keeps the web app.
- `stack-scripts update` takes later stack changes into the files a project copied, keeping its edits.
- Versioned edits and repeat-safe requests in workspaces, todos and the generators.
- Database migrations as their own deploy step, a backup guide and separate database users.
- Workspace invitations by mail, sent only from a verified address.
- Cloud Run settings for `iam-service` and the web app. Cloud Run is optional and was checked by dry run only.
- `iam-service`: sign-in with Google and Apple, and a browser sign-in that hands an app its session. Both are off until set up, and neither has been tried with a real provider.
- A privacy page template in the web app, linked from sign-in and sign-up. Fill it in before launch.
- `ConsentBanner` and `openConsentSettings` in the design system: ask for consent, remember it and let people change it.
- A public agent skill (`skills/gentlemans-stack`), a homepage prompt and pages on choosing, using and upgrading.

### Fixed

- Generated code passes the project's checks, and the deploy workflow works outside the stack.
- The audit feed records sign-ins through a provider. They ended in a redirect, which was taken for a failure.
- The web app checks the session against the iam-service port set in `.env`.
- Rate limits behind a proxy count the visitor's address instead of the proxy's.
- The account page says what deleting an account really removes.
- Long todo titles wrap on phones.
- `ws` is 8.23.4, which fixes two denial-of-service advisories (GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525).
- The docs site asks before Microsoft Clarity may set cookies, and has a privacy page.

### Copied files

- Security: `iam-service` refuses weakening settings, keeps invitation tokens out of logs and mails only for verified users.
- `iam-service`, the workspace and audit packages, the web app and the workflows changed for versioned edits, migrations and invitations.

## 1.4.0 (2026-12-29)

A new package, `@gentlemans-stack/capture` (`stack-capture`), takes screenshots and journey videos of an app from one `capture.yaml`, on made-up data.

### Added

- `capture`: Flutter, web apps and browser extensions, terminal apps, native iOS, Android and macOS apps, VS Code extensions, and a project's own harness. See [docs/capture.md](docs/capture.md).
- `brand-assets frame` puts captured pictures in device and window frames, including browser, terminal and TV.
- A MongoDB idempotency store that can commit with the handler's transaction.
- `stack-scripts skills` copies the stack's skills without touching a project's own.
- Project colors, radii and fonts are generated from whatever `tokens.json` holds.

### Changed

- `brand-assets capture` runs on the capture tool and reads the app's `capture.yaml`. A `capture` block in `brand-assets.config.json` still works when there is no `capture.yaml`.
- New Flutter apps from the `mobile-app` generator come with a `capture.yaml` and a capture harness.
- `brand-assets` draws its iPhone, iPad and Duo frames in code instead of using photo images, so store cards, banners and headers look different.

## 1.3.0 (2026-12-26)

The stack's libraries, connectors, Cloud Run scripts, Nx generators, shared scripts and lint config are now npm packages, so a product installs them with pnpm instead of copying them with `sync-from-stack`.

### Breaking changes and migration

- `sync-from-stack` is deprecated. Install the `@gentlemans-stack/*` packages and copy the rest once with the `project-files` generator; the README's "Starting a product" has the replacement for each synced path. Imports keep the `@gentlemans-stack/` scope.
- The shared Biome file moved from `biome.shared.jsonc` to `@gentlemans-stack/biome-config`. Extend that in `biome.jsonc`.
- The Docker and Flutter scripts read the default app and buildx builder from `defaultApp` and `dockerBuilder` in `gentlemans-stack.config.json`.
- `iam-service` now needs `IAM_SERVICE_REDIS_URI`, and its Redis user needs `+info`. For development without Redis or a mail server, set `IAM_SERVICE_EMAIL_ENABLED=false`; production refuses it.
- Accepting an invite now requires a verified email address. With Better Auth, invites therefore need working mail.
- IAM sessions and intent guards moved to a new package. Import `createIamSessionAuthProvider` and `createRequireIntent` from `@gentlemans-stack/auth-iam`.
- `createAuthenticateMiddleware` no longer counts failures itself. Pass `{ onFailure }` to keep the `auth.failures` metric.
- A rate limit rule that nothing enforces now throws on the endpoint's first call. If a second limiter handles that dimension, name it: `createClientIpRateLimitMiddleware({ otherDimensions: ["user"] })`.
- `USER_UNAUTHORIZED` metadata takes any string as `cause`, and `UnauthorizedReason` left the OpenAPI documents and generated mobile specs. Code that expects only the four stack causes must handle others.
- Local MongoDB is 8.0. An existing volume keeps its data and its 7.0 compatibility level.

### Added

- First release on npm of `app-error-model`, `app-errors`, `auth`, `auth-firebase`, `auth-iam`, `biome-config`, `cache`, `cloud-run`, `configuration`, `connector-factory`, `contract-kit`, `email`, `idempotency`, `mongodb-connector`, `nx-plugin`, `observability`, `queue-connector`, `rate-limit`, `redis-connector`, `request-logger`, `scripts`, `server-setup`, `smtp-email-connector` and `test-support`, all under `@gentlemans-stack/`.
- The generators work in a pnpm and Nx workspace outside the stack, and a new `project-files` generator writes the editor, lint, config, analysis and skill files once.
- `@gentlemans-stack/scripts` adds the `stack-scripts` command for the Docker, Flutter, check, observability, release and agent hook scripts.
- A new project picks its sign-in method: `init-project --identity=better-auth` (the default) or `--identity=firebase`, and keeps only that one. See [identity](docs/identity.md).
- Firebase sign-in with email, Google and Apple, on the same Better Auth sessions, workspaces and roles.
- `apps/todo-mobile` can run with Firebase sign-in on iOS, Android and the web. In a Firebase project it replaces `todo-ui`.
- `@gentlemans-stack/auth-firebase/emulator` reads unsigned Firebase Auth emulator tokens for local development and tests. It refuses to start unless `NODE_ENV` is `development` or `test` and `FIREBASE_AUTH_EMULATOR_HOST` is set, and always on Cloud Run.
- Password reset and email verification mails, with their pages in `todo-ui`, sent through a Redis job queue with five tries, and Mailpit for local mail.
- Idempotency keys: `todo.create` accepts an `Idempotency-Key` header and replays its first response for a repeat with the same input.
- Browser errors are reported as OpenTelemetry log records with the stack, masked page path, release and trace id, and production stacks can be decoded from hidden source maps.
- Linked Grafana dashboards for errors and for the Redis and MongoDB servers, with alerts, and trace ids on plain log lines.
- Git worktrees can run the app side by side, each with its own ports and databases.
- `server-setup` takes an optional favicon for its API reference page.
- A product can add its own unauthorized causes without changing the error model.
- CI checks the layer rules, coverage minimums, that tests notice broken changed lines and, for publishable packages, an install from the tarball. Pull requests get a template, CODEOWNERS and a review focus report.
- `scripts/release/first-publish.mjs` publishes a new package's first version and adds its npm trusted publisher.

### Changed

- Services start and keep working without Redis. While it is away there is no cache, rate limit or repeat protection, and an account mail is sent once, directly.
- Service images are about 320 MB smaller.
- Dependencies updated, including `fallow` 4 and `nodemailer` 11. `pnpm check:layers` now runs `fallow architecture --only-rules boundaries`.
- The local OpenTelemetry Collector batches in the exporter; its `batch` processor is deprecated.
- `pnpm bump` and the release plan now also read packages under `platforms/*/*`.
- The stack-specific skills were trimmed and the general ones removed; each remaining skill has tests (`pnpm eval:skills`).

### Fixed

- Browser metrics: first events are counted, values add up, and INP and CLS are no longer lost when a visitor leaves.
- The `todo-ui` production build starts in the browser again, and an unknown address shows a not found page.
- Generated and renamed projects build and pass their own checks.
- Three Cloud Run deploy bugs, `mongo-express` restarting forever, and the i18n build deleting files the type check reads.

### Security

- A configuration value that fails validation is no longer printed in the startup error.
- Admin impersonation is recorded in the audit log.
- The Collector strips URL credentials, queries and fragments from logs as well as traces.
- `domutils` is overridden to a patched release.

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
