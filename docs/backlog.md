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

### Safe edits and retries (built)

A `create` or `update` sent again with the same `Idempotency-Key` is applied once, and an `update` made from an old `version`
is refused: [data and correctness](correctness.md).

### Background jobs (built)

Account mails are queued in Redis with BullMQ and retried: [connectors/queue-connector](../connectors/queue-connector/README.md).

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

Sign-in, workspaces and todos against the services through clients generated from their OpenAPI specs. Todos work offline and sync later. It also has onboarding, guest use, profile and theme settings, account deletion and restore, development and production flavors, release signing and a web build: [apps/todo-mobile](../apps/todo-mobile/README.md).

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

### Starter for web and app products (built)

A web product and a Flutter app product on the published packages, made by `init-project` and updated with
`stack-scripts update`: [using the packages](using-the-packages.md), [upgrading](upgrading.md).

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
- **A non-Google deploy workflow.** [deploy-fly.md](deploy-fly.md) is an example guide only, not a supported target.

## Found while moving projects (not started)

Seen on 2027-01-02 while moving existing projects to the 2.0.1 packages. None is fixed.

- `@gentlemans-stack/biome-config` asks for one exact Biome version, so every project must move Biome with it.
- The `mobile-app` generator fails on a `tokens.json` without `fonts.emoji`.
- `stack-scripts flutter-codegen` failed in one project, which now runs `build_runner` directly.
- The `brand-assets` app icon generator draws one project's icons and splash differently, so it kept its own.

## Packaging (not started)

- **Decide on more packages.** Whether `design-tokens` and the web and mobile UI kits become standalone packages.
- **A `gentlemans-stack` CLI** (init, add, update, doctor) that wraps the Nx generators and replaces the shell installer.
  A `create-` wrapper would only download the stack and call `scripts/project/init-project.mjs`, which the README one-liner
  already runs through `tiged`; wait until that one-liner has been used on a real project.
- **More clouds.** `platforms/aws` and `platforms/azure`, and more `--deploy` targets. Only `platforms/gcp` exists.
- **Generator gaps.** Every generated service gets port 33003. `deploy-cloud-run.sh` names `platforms/gcp/cloud-run/` in its help
  and errors, a folder a new project does not have.
- **Never tried.** A generated Flutter app on a device or in a browser, and the public skill's rule that only the user's reply
  is a yes (added after an agent answered its own questions).

## Capture tool (planned)

The tool is in [capture](capture.md). The phases still open are in [capture-tool-plan.md](capture-tool-plan.md), in order:

- **Publish `@gentlemans-stack/capture`** after a rehearsal of the first publish, one command at a time with the user's yes.
  `brand-assets` must not be published with it as a dependency before it is on npm.
- **Pin SquadCred and nearsocket** to the published version, instead of the local tool path.

## IAM follow-ups

### Identity choice follow-ups (not started)

A new project picks its sign-in method ([identity.md](identity.md)). What is left:

- **Finish trying Firebase for real.** Google and Apple sign-in work on a Mac, an iPhone and in Chrome against a real project.
  Check email on devices, Google on an Android phone (the Android app has no Apple sign-in), Apple's name on the first sign-in,
  and Safari and Firefox, also for the popups on todo-site's account pages.
- **Try account deletion against real providers.** Revoking Apple's token has never run against Apple, and the app's delete
  and restore screens have only run against the Auth emulator and fakes.
- **Restore screen in todo-ui.** With a restore period on, the web app has no screen to request deletion or to restore, and
  `POST /api/auth/delete-user` is off. The period is off by default ([iam-service](../services/iam-service/README.md#deleting-an-account)).
- **Admin screens** for a Firebase project, in the Flutter app.
- **Own mails and links with Firebase**: create the verification and reset links with the Firebase Admin SDK
  (`generateEmailVerificationLink`, `generatePasswordResetLink`), send them over SMTP in our own templates and host the page
  that completes them. A Firebase project removes the SMTP, queue and template code today, so that has to be kept and shared.
- **Flutter web for projects that have `todo-ui`.**
- **Move squadcred, mqtizer5 and DeskMate** onto the stack packages.
  - User ids are the main cost. squadcred and mqtizer5 identify people by Firebase uid, and iam-service makes its own.
    Moving means creating an IAM user and a `firebase` account row per person, then rewriting every stored uid, or keeping a
    uid lookup through `account.accountId`. Test it on a copy of the data first.
  - squadcred stores the uid as the user's `_id`. It can take a smaller step first: swap its own token check for
    `platforms/gcp/auth-firebase` and keep its uids.
  - mqtizer5 already uses `auth-firebase` and stores the uid as `firebaseAuthID`. It has its own `workspaces` collection and
    roles, so it needs a data migration or its own `resolveRole`, which `createRequireIntent` accepts.
  - DeskMate can stop excluding `libs/auth`, since the core no longer needs observability or `not_a_member`.

### Workspaces follow-ups (not started)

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
- Swapping Better Auth's limiter to `libs/rate-limit` storage.

## todo-mobile follow-ups (not started)

Left over from [apps/todo-mobile](../apps/todo-mobile/README.md), most important first:

- Check on an Android emulator or device (only the debug APK build was checked), and run the `capture` target once.
- Make a signed iOS and macOS build with the documented commands. Neither has been run.
- A web store that keeps unsent changes across a reload. Today the web store is in memory, so a reload loses them
  ([README](../apps/todo-mobile/README.md#offline-use-and-guests)).
- Two-factor sign-in, password reset and email verification.
- GitHub and Discord sign-in, which need a browser round trip and a deep link back into the app.
- Before release, return from a browser sign-in through a verified `https` app link instead of the app's own scheme, which another
  app can claim.
- Crash reports for both sign-in methods, with no personal data. Crashlytics needs Firebase and does not cover web; `sentry_flutter`
  was proposed. `scripts/flutter/build-bundles.mjs` only knows the Crashlytics symbol upload.

## Social sign-in for the Flutter app, parked on 2026-12-31 (not started)

The app product ships with Firebase sign-in only. Better Auth with social login in the app comes later.

- **Done:** iam-service signs in Google and Apple from an ID token and hands a browser sign-in back to an app, both off until set up.
  Released in 1.5.0. Specs use a stand-in provider. The console steps are in the [iam-service README](../services/iam-service/README.md).
- **Never tried:** a real Google, Apple or GitHub account, or a phone.
- **First:** a proof in a throwaway app: Google and Apple by ID token on an iPhone (sign in with Apple twice), then GitHub through the
  browser on an iPhone and an Android phone.
- **Then, in the app:** Google, Apple, GitHub and Discord in `sign_in/better_auth.dart` (ID token where the platform has it, else the
  browser handoff; email and password stay), tests on each platform, and the setup docs.
- **Then, around it:** linked providers in settings; revoking Apple's token without Firebase; website pages for account deletion,
  restore and the verification and reset mails; a sign-in choice for app products in `init-project`, the homepage and the skill.
- **Needs from the user:** client ids per platform, an Apple Services ID and key, GitHub and Discord OAuth apps, an https address for
  iam-service, a mail server and Redis.
- **Full design:** Phase 9 of `docs/starter-plan.md` at commit `bc589e1`.

## Production-readiness gaps

Found in a review of what a production SaaS needs beyond what the stack has. Most important first.

### Personal and health data (not started)

The starter is not ready for real health data. This is what is missing, for health data and mostly for any personal data:

- **Purge.** `purge-accounts` and `purge-todos` erase a deleted account's data
  ([iam-service](../services/iam-service/README.md#account-deletion)). Nothing schedules them, and the Cloud Run scheduler
  commands are untested. Audit entries stay without personal fields, and nothing says what backups keep. A new service with
  personal data needs its own purge.
- **Export** of everything stored about one person, in a file they can download.
- **Consent records**: who agreed to which version of which text, when, and when they withdrew it. The consent banner keeps the
  answer in the browser only. Sign-up needs the same for terms, and a terms page template and an age question for products that need them.
- **Health-data safeguards**: a log of who read a record, encryption of chosen fields, and a test that health fields never reach a log.
- **Retention.** Both services create the audit repository without `retentionDays`, so names, email and IP addresses stay for ever.
- **Required two-factor sign-in for admins**, who can impersonate users and set passwords. Today it is optional.
- **A breach plan**: a page with the steps and contacts, and a `security.txt`.

### Backend (not started)

- **Backups on a hosted database**, and a restore done once as a test. There is a page on backups, and nobody has restored one yet.
- **Alerts and probes.** The health route answers 200 when MongoDB is down, the deploy sets no startup, liveness or readiness
  probe, no alert covers latency, and Cloud Run settings do not set `OTEL_EXPORTER_OTLP_ENDPOINT`, so production telemetry goes nowhere.
- **Duplicate mail on a job retry.** A mail job that runs again after a lost SMTP answer sends a second mail. Give each mail a
  job ID and record that it was sent.
- **Members and invitations.** Their lists have no pages, because members are embedded in the workspace document, and
  `members.list` and `invitations.listMine` look up each user or workspace in its own query. Fetch them in one query, and cap
  the members of a workspace.
- **Audit feed order.** `audit.repository.ts` sorts by `_id` first while its cursor compares `at` first, so entries saved out
  of order may be skipped between pages. Use one order for both.
- **API reference script.** Every service's `/docs` page loads Scalar from a public CDN, with no fixed version. Serve it from the service.
- **Billing** (optional add-on). Plans, subscriptions, usage limits and a Stripe webhook receiver.

### Background jobs follow-ups (not started)

The queue runs account mails only. Not built: scheduled jobs, webhook delivery, a worker as its own process, a dashboard,
and queue wiring in the generators.

### Frontend (not started)

- **Loading and error states.** Lists load behind one line of text and settings render nothing. A failed request looks like an
  empty list in members, invites and workspaces, and a failed "complete" shows nothing.
- **Layout shift** when the pending invitations banner arrives above the page.
- **Compression**: the web server sends JavaScript, CSS and HTML uncompressed.
- **Reduced motion**: dialogs and accordions animate for people who asked their system for less motion.
- **Notifications and file upload** with a storage connector, for products that need them.

### Later (not started)

Feature flags, an API versioning and deprecation policy, outbound webhooks and search.

## Docs site follow-ups (planned)

- The "Maintainer to confirm" reasons in the `docs/stack-*.md` pages. Only the maintainer can give them.
- Browser checks for reduced motion, no JavaScript, Firefox and Safari.
- The generated docs site does not copy `docs/diagrams`: images use the GitHub URL, or become alt text without `--repo`.
- `docs-lint` only checks the pages a site lists in `apps/*/site-pages.json` under `docs/`, so a generated site with another `docsPath` goes unchecked.
