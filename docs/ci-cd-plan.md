---
title: CI/CD plan
description: Phased plan for GitHub Actions CI, cached builds, supply-chain checks, docs and Cloud Run deploys, and the reusable workflow kit other stack projects copy.
---

# CI/CD plan

Gentleman's Stack gets GitHub Actions CI and CD. Every pull request runs `pnpm verify`, the tests, the todo-ui e2e, the
IAM boundary check, `trail check`, a secret scan, a dependency audit and performance/accessibility budgets. Cached runs
should be short. The docs site deploys to GitHub Pages from `main`, and Cloud Run deploys run from a workflow that signs
in with Workload Identity Federation. When every phase is done, the `.github/` kit (one composite setup action and a few
reusable workflows) is documented in `docs/ci-cd.md` and travels to downstream projects through `sync-from-stack`. That
page also records measured cold-cache and warm-cache run times.

This file is a working plan, not a docs-site page: it is deliberately not listed in `apps/docs/site-pages.json`.
Delete it when the last phase ships; git history keeps it.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- **Branching: one branch for the whole plan, `ci-cd`**, cut from `main`. Every phase commits to it. Phases 1 to 3 need
  the branch pushed and a pull request open (draft is fine) because workflows only run on GitHub. Pushing and opening
  the PR are outward-facing, so ask the user first, every time. Merge into `main` once, when the user approves. The
  exceptions are the workflows that only run on `main` or by `workflow_dispatch` (docs deploy, Cloud Run CD, cache
  saves): those cannot be fully tested until the merge, and their phases list that as a post-merge check. If the user
  wants the cache and docs value sooner, they may merge `ci-cd` to `main` after Phase 3 and keep working on the same
  branch name. Ask, never assume.
- **Model column:** `claude-agent/haiku` is for mechanical rows, `claude-agent/sonnet` for normal implementation, and
  `claude-agent/opus` only for:
  - Phase 1 row 1, the verified facts sheet: every later workflow copies its action versions, inputs and cache
    semantics. A wrong version or deprecated input would spread silently into every file.
  - Phase 1 row 3, the setup action and cache-key design: a cross-cutting design that every job in phases 1 to 7
    uses. A bad key or scope gives silent cache misses or eviction thrash that is expensive to find later.
  - Phase 5 row 3 (WIF-authenticated deploy workflow): security-sensitive (cloud credentials, token permissions,
    environment protection), and a mistake deploys to production.
  - Phase 6 row 1 (nonce-based CSP in the todo-ui server render): security-sensitive; a weak CSP looks fine in review
    and a too-strict one breaks hydration only at runtime.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model).
  `claude-agent/sonnet` rows run inline.
- **`claude-agent/haiku` and `claude-agent/opus` rows run as subagents** when the harness can choose a subagent
  model; otherwise run them inline. The brief must stand alone: task row, files, the phase's "Done when" check and,
  for opus, its reason. The coordinator reviews the diff, runs `pnpm fix && pnpm verify` (plus
  `node scripts/docs-lint.mjs` after any docs change), then ticks the box.
- **Batch:** consecutive haiku rows on nearby files go to one subagent; a lone one-file haiku row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (the harness's new-session command with the tier's model) only if the user wants to
  steer it.
- **USER ACTION** items are listed under each phase, outside the task table. Only the repository owner can do them
  (GitHub settings, secrets, variables, Pages, branch protection, GCP). The coordinator stops, tells the user exactly
  what to do, and waits. It never tries them through `gh api` or `gcloud` itself.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log", tool quirks in
  `docs/learnings.md`.

## Ground rules

- **Runtime.** Node 26 and pnpm 12.23.0 (the Dockerfiles pin `ARG PNPM_VERSION=12.23.0` and install pnpm with npm,
  because Node 26 no longer ships corepack). Root `package.json` has **no** `packageManager` and no `engines` or
  `devEngines` field today. CI must not run `corepack enable` and must not pin an old pnpm.
- **Nx 23.2.0.** `nx.json` sets `neverConnectToCloud: true` and `analytics: false`. The local cache is `.nx/cache`
  (gitignored). Vitest CI targets are named `test-ci` (the `@nx/vitest` plugin's `ciTargetName`). `pnpm verify` does
  **not** run tests: it is typecheck, `ultracite check`, `check:iam-boundary`, `run-many -t build --all` and
  `run-many -t sync-deploy-deps --all`.
- **Projects that need extra tooling.** `todo-mobile` is an Nx project tagged `platform:flutter`, with `analyze`,
  `format-check` and `test` targets that need the Flutter SDK. No Flutter version is pinned (pubspec says Dart
  `sdk: ^3.13.4`). Domain repository specs start `MongoMemoryReplSet` (mongodb-memory-server ^11.2.0, which
  downloads a mongod binary). The todo-ui e2e (`apps/todo-ui/playwright.config.ts`) starts `iam-service` and
  `todo-ui` itself. It needs MongoDB from `LOCAL_INFRA/docker-compose.yml` (a single-node replica set with a
  healthcheck) and `E2E_PASSWORD` (8+ characters) from the environment.
- **Layout.**
  - Reusable pieces go in `.github/actions/<name>/action.yml` (composite actions).
  - Reusable workflows go at the top level of `.github/workflows/` with an `_` prefix and `on: workflow_call`. GitHub
    does not load workflows from subfolders, so there is no `templates/` folder.
  - Entry workflows (`ci.yml`, `security.yml`, `docs.yml`, `deploy-cloud-run.yml`) are thin callers.
  - `.github/context-mode/` is local agent session stats. `.gitignore` line 80 already ignores it, it is not CI, and
    nothing in the plan touches it.
- **Scripts** are plain Node `.mjs` in `scripts/`, following the `script-writer` skill: `scripts/lib/help.mjs` for
  `--help`, and no argument-parsing library. Formatting is tabs and Biome via `pnpm fix`.
- **Safety.**
  - No long-lived cloud keys. GCP uses Workload Identity Federation.
  - Every workflow declares top-level `permissions: contents: read` and widens it per job only where needed.
  - Secrets are never echoed, and `E2E_PASSWORD` is a repository secret or a per-run random value, never in a file.
  - Workflows triggered by `pull_request` never get deploy credentials. Never use `pull_request_target`.
- **Verify, do not guess.** Look up every action's current major version and inputs in its README or release page,
  or with Context7, at the time of writing (Phase 1 row 1 records them). Versions seen on 2026-12-05 and still to be
  confirmed:
  - `actions/checkout` v7, `actions/setup-node` v7, `actions/cache` v6 (with `cache/restore` and `cache/save`)
  - `pnpm/setup` v3 (installs pnpm 11+ and a Node runtime, caches the store, has a `save-cache` input),
    `pnpm/action-setup` v6
  - `nrwl/nx-set-shas` v5, `dorny/paths-filter` v4, `subosito/flutter-action` v2
  - `gitleaks/gitleaks-action` v3 (no license needed for a user-owned repo; this repo is user-owned and public),
    `actions/dependency-review-action` v5
  - `actions/configure-pages` v6, `actions/upload-pages-artifact` v5, `actions/deploy-pages` v5,
    `actions/upload-artifact` v7
  - `google-github-actions/auth` v3, `google-github-actions/setup-gcloud` v3
  - `treosh/lighthouse-ci-action` 12.x

## Caching design

Everything is cached with GitHub Actions cache. There is no custom runner image, no Docker base image for CI, and no
Nx Cloud.

| What | Path | Key | Restore keys | Saved when |
| --- | --- | --- | --- | --- |
| pnpm store (and the pnpm binary) | managed by `pnpm/setup` `cache: true` | lockfile hash (the action's own key) | the action's fallback | `save-cache` true only on `push` to `main` |
| Nx local cache | `.nx/cache` | `nx-<os>-<lockfile hash>-<sha>` | `nx-<os>-<lockfile hash>-`, `nx-<os>-` | `push` to `main`, after the job passes |
| Playwright browsers | `~/.cache/ms-playwright` | `pw-<os>-<installed @playwright/test version>` | none | `push` to `main`; system deps (`playwright install-deps`) always run, since apt packages are not cached |
| mongodb-memory-server binary | the directory set by `MONGOMS_DOWNLOAD_DIR` (row 1 confirms the variable) | `mongoms-<os>-<mongodb-memory-server version>-<binary version>` | none | `push` to `main` |
| Flutter SDK and pub cache | `subosito/flutter-action` `cache: true` | the action's key (version, channel, arch) plus the `pubspec.lock` hash for pub | the action's fallback | the action decides; row 1 checks whether it can be limited to `main` |
| Lighthouse CI | Chrome comes from the runner image; `@lhci/cli` comes from the pnpm store | none extra | none | nothing extra to save |

Rules:

- **Restore everywhere, save only on `main`.** A PR's caches are scoped to its own ref and cannot be read by other
  PRs. Saving them only adds eviction pressure on the repository's cache quota (10 GB by default; Phase 1 row 1
  confirms the current limit and eviction rule). PR jobs therefore use `actions/cache/restore`, and `main` jobs add an
  `actions/cache/save` step guarded by `github.event_name == 'push' && github.ref == 'refs/heads/main'`.
- **The Nx cache key ends in `github.sha`.** Every `main` run writes a fresh entry, and restore-keys pick the newest
  prefix match. Old entries age out (unused for 7 days) or get evicted.
- **`nx affected` on PRs:**
  - `actions/checkout` with `fetch-depth: 0` (and `filter: tree:0` if row 1 confirms it is still recommended), then
    `nrwl/nx-set-shas` v5, which exports `NX_BASE` and `NX_HEAD` from the last successful `main` run.
  - Pass `main-branch-name: main`. The job needs `actions: read` permission for the API lookup; row 1 confirms that.
  - Every affected command passes `--exclude=tag:platform:flutter` except in the Flutter job. Row 1 confirms `--exclude`
    accepts a tag pattern in Nx 23.
- **Concurrency:** `group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}` with
  `cancel-in-progress: true` on PR workflows. `main` and deploy workflows keep `cancel-in-progress: false`, so a save
  or a deploy is never cut off halfway.
- **Measured target.** Phase 1 records wall time per job for three runs on the open PR: a cold run (no caches), a warm
  run (caches from `main`, unchanged code), and a one-file-change run. The numbers go in a table in `docs/ci-cd.md`.
  The goal is a warm `verify` job at or under half its cold time; if it misses, log why in the Decisions log. Phase 8
  repeats the measurement with every job in place.
- **Nx Cloud** stays a documented opt-in in `docs/ci-cd.md` (remote cache and distribution). It is not built, and
  `neverConnectToCloud` stays `true`.

## Workflow file list

| File | Kind | Why it exists |
| --- | --- | --- |
| `.github/actions/setup/action.yml` | composite action | One place for checkout-independent setup: pnpm and Node via `pnpm/setup`, `pnpm install --frozen-lockfile`, Nx cache restore, and optional Playwright, mongodb-memory-server and Flutter restores behind boolean inputs. It outputs the cache keys so the caller can save them. |
| `.github/actions/save-caches/action.yml` | composite action | The matching `actions/cache/save` steps, run only on `main`. It is separate because a composite action has no post step of its own. |
| `.github/workflows/_verify.yml` | reusable (`workflow_call`) | Jobs `verify` (`pnpm verify`), `test` (affected `test-ci`), `e2e` (todo-ui Playwright), `flutter` (path-filtered), `trail` (`trail check`) and `stack-sync` (`sync-from-stack --check`, skipped when `stack-sync.json` is absent). Boolean inputs let a downstream project turn jobs off. |
| `.github/workflows/_budgets.yml` | reusable | Bundle size, Lighthouse and axe for one web app. Inputs: the app's Nx project and the URL path. |
| `.github/workflows/_security.yml` | reusable | gitleaks, `pnpm audit` and, on PRs, `dependency-review-action`. |
| `.github/workflows/ci.yml` | entry | On `pull_request` and `push` to `main`: calls `_verify.yml` and `_budgets.yml`. |
| `.github/workflows/security.yml` | entry | On `pull_request`, `push` to `main` and a weekly `schedule`: calls `_security.yml`. |
| `.github/workflows/docs.yml` | entry | Builds the docs on PRs, and builds and deploys them to Pages on `push` to `main` (paths-filtered to `docs/**`, `apps/docs/**` and the lockfile). |
| `.github/workflows/deploy-cloud-run.yml` | entry | `workflow_dispatch` with a `service` choice, using the `production` environment and WIF. |
| `.github/dependabot.yml` | config | npm (the pnpm workspace and catalog) and github-actions updates. |

Entry workflows call the reusable ones locally (`uses: ./.github/workflows/_verify.yml`), not cross-repo. Downstream
projects get the `_*.yml` files and `.github/actions/` through `sync-from-stack` (Phase 7) and keep their own entry
workflows.

## Phase 1: Setup action, caching and a minimal PR workflow

**Value:** every PR gets typecheck, lint, the IAM boundary check, builds and tests on GitHub, with pnpm and Nx caches.
Cold and warm run times are on record.
**Done when:**
- Locally: `pnpm fix && pnpm verify` passes.
- `actionlint` (run with `pnpm dlx` or the binary row 1 names) reports nothing on `.github/`.
- On GitHub: `gh run list --workflow ci.yml --branch ci-cd` shows a green run, and `gh run view <id> --log` shows
  `Cache restored` for the pnpm store and Nx after the cold run. On the second run, `gh run view <id>` shows the warm
  time below the cold time.
- `docs/ci-cd.md` holds the timing table.
- Post-merge check: the first `push` to `main` run saves the caches, and `gh cache list` shows `nx-` and pnpm entries
  keyed on `refs/heads/main`.

| Done | Task | Model |
|---|---|---|
| [ ] | Write `docs/ci-cd-facts.md` (a scratch file, deleted in Phase 8) with verified facts only, each with its source URL or Context7 ID: the current major version and the inputs used for every action in Ground rules; whether `pnpm/setup` v3 respects `save-cache: false` and runs its post-step save when nested in a composite action; the `nx-set-shas` v5 permissions and the checkout settings it recommends; Nx 23 `affected --exclude` with tag patterns; the mongodb-memory-server 11 download-dir variable and the mongod version it pulls; the Actions cache quota and eviction rule; whether `subosito/flutter-action` caching can be restore-only; how to install `trail` 0.30.x on a Linux runner and whether `trail check` needs network or an API key; and Dependabot's support for pnpm 12, catalogs and `cooldown`. Mark anything unverifiable as UNVERIFIED. | claude-agent/opus |
| [ ] | Add `"packageManager": "pnpm@12.23.0"` and a Node 26 runtime pin to root `package.json`. Use `devEngines.runtime` if row 1 confirms `pnpm/setup` reads it; otherwise add a `.node-version` file with `26`. Confirm `pnpm install` locally is unchanged, and add a comment in both Dockerfiles that their `PNPM_VERSION` must match `packageManager`. | claude-agent/sonnet |
| [ ] | Create `.github/actions/setup/action.yml` and `.github/actions/save-caches/action.yml` following the Caching design table. Inputs: `playwright`, `mongodb-binary`, `flutter` (all boolean, default false) and `save` (default false). Outputs: each cache key. Use `pnpm/setup` with `cache: true` and set `save-cache` from `save`. | claude-agent/opus |
| [ ] | Create `.github/workflows/_verify.yml` (`workflow_call`) with jobs `verify` (`pnpm verify`) and `test` (`pnpm nx affected -t test-ci --exclude=tag:platform:flutter` after `nrwl/nx-set-shas`, with `mongodb-binary: true`). Top-level `permissions: contents: read`, plus `actions: read` on jobs that use nx-set-shas. Each job ends with `save-caches`, guarded to `main` pushes. | claude-agent/sonnet |
| [ ] | Create `.github/workflows/ci.yml`: `pull_request` and `push` to `main`, the concurrency group from the Caching design, and a call to `_verify.yml`. | claude-agent/haiku |
| [ ] | Run `actionlint` on `.github/` and fix every finding. Record the command in `docs/ci-cd.md`. | claude-agent/haiku |
| [ ] | Create `docs/ci-cd.md` from `docs/DOC_TEMPLATE.md`'s page shape, with `title` and `description` frontmatter. Sections: what CI runs, the caching design (copy the table above), the workflow file list, and the timing table (cold, warm, one-file change, per job). Add it to `apps/docs/site-pages.json`, `docs/meta.json` (under "How it works") and `docs/architecture.md`'s index. Run `node scripts/docs-lint.mjs`. | claude-agent/sonnet |
| [ ] | After the user pushes `ci-cd` and opens a draft PR: trigger a cold run, then a warm one with `gh run rerun <id>`, then a one-file-change push. Read the times from `gh run view <id> --json jobs` and fill the table in `docs/ci-cd.md`. | claude-agent/haiku |

USER ACTION:
- Approve pushing branch `ci-cd` and opening a draft PR (`gh pr create --draft --base main --head ci-cd`).
- Settings → Actions → General: confirm "Allow all actions" or allow-list the actions named in Ground rules; set the
  default `GITHUB_TOKEN` permission to read-only.

## Phase 2: e2e, Flutter, trail check and stack-sync check in PR CI

**Value:** the full PR gate from the backlog: the todo-ui e2e against real services, the Flutter quality gate when
mobile files change, `trail check` and the downstream `sync-from-stack --check`.
**Done when:**
- `pnpm nx e2e todo-ui` passes locally with `pnpm infra:up` running and `E2E_PASSWORD` set.
- `gh run view <id>` on the PR shows jobs `e2e`, `trail` and `stack-sync` (skipped in the stack) green, and `flutter`
  skipped.
- A throwaway commit that touches `apps/todo-mobile/lib/` makes `flutter` run and pass; revert it afterwards.
- The warm `e2e` log shows the Playwright browsers restored from cache.

| Done | Task | Model |
|---|---|---|
| [ ] | Add an `e2e` job to `_verify.yml`:<br>- Setup with `playwright: true`.<br>- Then `docker compose -f LOCAL_INFRA/docker-compose.yml up -d --wait`, then `pnpm exec playwright install-deps chromium` (run from `apps/todo-ui`), then `pnpm nx e2e todo-ui`.<br>- `E2E_PASSWORD` comes from `${{ secrets.E2E_PASSWORD }}`, falling back to a per-run random value written to `$GITHUB_ENV` with `::add-mask::`.<br>- Create a CI `.env` for iam-service from the variables `.env.example` marks as required (read it, and use test-only values).<br>- Upload nothing that could hold credentials: no traces, and no `e2e/.auth`. | claude-agent/sonnet |
| [ ] | If the e2e needs an env var or a wait that the local flow gets from a developer's `.env`, write it down in `apps/todo-ui/README.md` and add a `docs/learnings.md` entry. | claude-agent/haiku |
| [ ] | Pin the Flutter version: add `apps/todo-mobile/.fvmrc` or the file `subosito/flutter-action` reads (per row 1 of Phase 1), set to the version `flutter --version` reports locally, and note it in `apps/todo-mobile/README.md`. | claude-agent/haiku |
| [ ] | Add a `flutter` job to `_verify.yml`:<br>- Gate it with `dorny/paths-filter` on `apps/todo-mobile/**`, `ui-libs/design-tokens/**` and `services/*/openapi*`. Check the real spec paths in `scripts/flutter/sync-api-schema.mjs`.<br>- Set up with `flutter: true`, then run `pnpm nx run-many -t format-check,analyze,test --projects=tag:platform:flutter`. | claude-agent/sonnet |
| [ ] | Add a `trail` job that installs trail the way Phase 1's facts sheet says, then runs `trail check --base origin/main`, with checkout `fetch-depth: 0`. If the facts sheet says it needs an API key or is UNVERIFIED, set `continue-on-error: true` and log that in the Decisions log. | claude-agent/sonnet |
| [ ] | Add a `stack-sync` job: `if: hashFiles('stack-sync.json') != ''`, then `node scripts/sync-from-stack.mjs --check`. Without a stack checkout it checks for hand edits only; see the script's "Stack not found" branch. | claude-agent/haiku |
| [ ] | Update `docs/ci-cd.md` with the new jobs, the required `E2E_PASSWORD` secret and the Flutter path filter. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |

USER ACTION:
- Optional: add the repository secret `E2E_PASSWORD` (8+ characters). Without it, each run uses a random value.

## Phase 3: Supply chain: gitleaks, dependency audit and Dependabot

**Value:** leaked secrets and vulnerable dependencies fail PRs. Dependency and action updates arrive as grouped,
reviewed PRs.
**Done when:**
- `gh run list --workflow security.yml` is green on the PR.
- A local `pnpm audit --audit-level=high` matches the CI result.
- After merge: `gh api repos/:owner/:repo/dependabot/alerts` responds, and Insights → Dependency graph → Dependabot
  shows both ecosystems checked without errors.
- One catalog bump PR from Dependabot edits `pnpm-workspace.yaml` and `pnpm-lock.yaml` together. If it does not,
  Renovate is the fallback, and that is logged.

| Done | Task | Model |
|---|---|---|
| [ ] | Create `.github/workflows/_security.yml` with three jobs:<br>- `gitleaks/gitleaks-action` (checkout `fetch-depth: 0`, `GITHUB_TOKEN` env).<br>- `pnpm audit --audit-level=high`, using setup with no Nx restore.<br>- `actions/dependency-review-action` when `github.event_name == 'pull_request'`.<br>Add `.gitleaks.toml` only if the first run flags known test fixtures; allow-list them by path, not by rule. | claude-agent/sonnet |
| [ ] | Create `.github/workflows/security.yml`: `pull_request`, `push` to `main` and a weekly `schedule`, calling `_security.yml`, with the PR concurrency group. | claude-agent/haiku |
| [ ] | Create `.github/dependabot.yml`:<br>- `npm` at `/` (catalog support per the facts sheet), with groups for the Nx family, OpenTelemetry, oRPC, TanStack and Storybook (the groups already commented in `pnpm-workspace.yaml`), a weekly schedule, and a `cooldown` of at least pnpm's `minimumReleaseAge` (check `pnpm config get minimumReleaseAge`).<br>- `github-actions` at `/` with a weekly schedule and all updates in one group. | claude-agent/sonnet |
| [ ] | Update `SECURITY.md` ("What the stack already does") and `docs/ci-cd.md` with the scans, and add a `docs/stack-operations.md` entry for the Dependabot-over-Renovate choice and its reason. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |

USER ACTION:
- Settings → Code security: enable Dependency graph, Dependabot alerts and Dependabot security updates.

## Phase 4: Docs site to GitHub Pages

**Value:** merging docs changes publishes the site. The manual `pnpm docs:deploy` and the `gh-pages` branch are
retired.
**Done when:**
- PR run: the `docs` build job is green, and `gh run view <id>` shows `pnpm docs:build` and
  `node scripts/check-built-links.mjs` passed.
- After merge: `gh run list --workflow docs.yml --branch main` is green, the site at the custom domain serves the new
  build, and the page source shows the Clarity tag.
- **Risk:** this publishes to the public site. The first deploy switches the Pages source from the `gh-pages` branch
  to Actions. Keep `docs:deploy` until a deploy from Actions is confirmed live, so there is a rollback.

| Done | Task | Model |
|---|---|---|
| [ ] | Create `.github/workflows/docs.yml`:<br>- On `pull_request` and `push` to `main`, path-filtered (`docs/**`, `apps/docs/**`, `pnpm-lock.yaml`, `ui-libs/design-tokens/**`).<br>- Job `build`: setup, `pnpm docs:check-links` with `VITE_CLARITY_ID: ${{ vars.VITE_CLARITY_ID }}`, then `actions/configure-pages` and `actions/upload-pages-artifact` from `apps/docs/dist/client`. Check whether the artifact needs `.nojekyll`; `docs:deploy` passes `--nojekyll`.<br>- Job `deploy`: only on `main`, `needs: build`, `environment: github-pages`, `permissions: pages: write, id-token: write`, and `actions/deploy-pages`.<br>- Concurrency group `pages`, `cancel-in-progress: false`. | claude-agent/sonnet |
| [ ] | Check that the built site works at the domain root with no base path (the current deploy assumes that), and that `apps/docs/public` has no `CNAME`: with the Actions source, Pages takes the domain from Settings. Record the finding in `docs/learnings.md`. | claude-agent/haiku |
| [ ] | After the user confirms the Actions deploy is live: remove the `docs:deploy` and `docs:deploy:dry` scripts and the `gh-pages` catalog and devDependency entries, run `pnpm install`, and update `README.md`'s commands, `apps/docs/README.md` and `docs/ci-cd.md`. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |

USER ACTION:
- Settings → Pages → Build and deployment → Source: **GitHub Actions**. Re-enter the custom domain
  `gentlemans-stack.sanyamarya.com` there and keep "Enforce HTTPS".
- Settings → Secrets and variables → Actions → Variables: add `VITE_CLARITY_ID` (the value from `apps/docs/.env`). It
  is a public site ID, so a variable, not a secret.
- After the first good deploy: delete the old `gh-pages` branch.

## Phase 5: Performance budget and axe

**Value:** PRs fail when the todo-ui bundle grows past budget, the landing page drops below its Lighthouse scores, or
axe finds accessibility violations.
**Done when:**
- Locally, `node scripts/check-bundle-size.mjs todo-ui` passes, and fails after a test change that lowers the budget.
- `pnpm nx e2e todo-ui` runs the axe spec green.
- `gh run view <id>` on the PR shows the `budgets` job green, with the Lighthouse report uploaded as an artifact.

| Done | Task | Model |
|---|---|---|
| [ ] | Write `scripts/check-bundle-size.mjs` (script-writer conventions, `--help`): it reads `apps/<app>/budget.json` (glob to max gzip KB), sums the gzip sizes of matching files in the app's build output (find the real client dist path from `pnpm nx build todo-ui`), prints a table and exits non-zero over budget. Add a `scripts/check-bundle-size.test.mjs` the way `scripts/built-links.test.mjs` does it. | claude-agent/sonnet |
| [ ] | Create `apps/todo-ui/budget.json` from today's build sizes plus 10% headroom, and record the baseline in `docs/ci-cd.md`. | claude-agent/haiku |
| [ ] | Add `@axe-core/playwright` to the catalog and root devDependencies (check its current version and API with Context7). Add `apps/todo-ui/e2e/accessibility.spec.ts`: it scans the landing page and the signed-in todo list, fails on serious or critical violations, and follows `e2e/fixtures.ts`. | claude-agent/sonnet |
| [ ] | Add `apps/todo-ui/lighthouserc.json`: collect from the built todo-ui served with `pnpm nx serve-static todo-ui` (or `preview`, whichever serves the landing page without IAM), assert performance, accessibility and best-practices scores (start at today's measured scores rounded down), and upload with `temporary-public-storage` off, using a local filesystem target. | claude-agent/sonnet |
| [ ] | Create `.github/workflows/_budgets.yml` (inputs `app` and `path`): setup, build, run `check-bundle-size.mjs`, run Lighthouse via `treosh/lighthouse-ci-action` with `configPath`, and upload the report with `actions/upload-artifact`. Call it from `ci.yml` for `todo-ui`. | claude-agent/sonnet |
| [ ] | Document the budgets, how to raise one on purpose, and the axe spec in `docs/ci-cd.md` and `apps/todo-ui/README.md`. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |

## Phase 6: Security headers and nonce-based CSP on the todo-ui server render

**Value:** todo-ui HTML responses carry security headers and a per-request nonce CSP, closing the backlog item. API
responses already get `secureHeaders` in `libs/server-setup/src/lib/service-server.ts`.
**Done when:**
- `pnpm nx test todo-ui` passes, including a new test that two requests get different nonces and that every inline
  `<script>` carries the nonce.
- `pnpm nx e2e todo-ui` passes with no CSP violations in the console (assert it in a spec).
- `curl -sI` against `pnpm nx preview todo-ui` shows `Content-Security-Policy`, `X-Content-Type-Options`,
  `Referrer-Policy` and `Strict-Transport-Security`.
- The `budgets` Lighthouse best-practices score has not dropped.

| Done | Task | Model |
|---|---|---|
| [ ] | In `apps/todo-ui/src/server.ts`, wrap the fetch handler:<br>- Generate a nonce per request (`crypto.getRandomValues`) and pass it to TanStack Start's SSR so its inline scripts get it. Check the current API with Context7: `@tanstack/react-start` and router `ssr.nonce` or its successor.<br>- Set CSP (`default-src 'self'`, `script-src 'nonce-…' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, plus `connect-src` for IAM, todo-service and the OTLP endpoint from `observability` config) and the same basic headers the services set.<br>- Report-only first if any third-party script needs it. | claude-agent/opus |
| [ ] | Add the unit test and the e2e CSP-violation assertion described in Done when. | claude-agent/sonnet |
| [ ] | Update `SECURITY.md`, `docs/request-lifecycle.md` (if the todo-ui server chain is described there), `docs/backlog.md` and `apps/todo-ui/README.md`. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |

## Phase 7: CD to Cloud Run, and a non-GCP deploy guide

**Value:** the owner deploys a service to Cloud Run from GitHub with one dispatch, using short-lived credentials
through Workload Identity Federation. A guide shows the same image going to one non-GCP target.
**Done when:**
- `gh workflow run deploy-cloud-run.yml -f service=todo-service -f dry_run=true` runs green, and its log shows only
  `[dry-run]` commands.
- A real run (after user approval in the `production` environment) leaves `gcloud run services describe todo-service`
  pointing at an image tagged with the commit SHA.
- **Risk:** this deploys to production and spends cloud money. The real run happens only after the user approves it in
  the environment gate. Rollback is `gcloud run services update-traffic <service> --to-revisions=<previous>=100`,
  documented in `docs/ci-cd.md`.

| Done | Task | Model |
|---|---|---|
| [ ] | Generate a Cloud Run config for `todo-service`: no service has `cloud-run.config.sh` today. Use the generator path in `docs/generators.md` (`--deploy=cloud-run`) or write the file from the variables listed in `platforms/gcp/cloud-run/README.md`. Verify with `platforms/gcp/cloud-run/deploy-cloud-run.sh --dry-run todo-service`. | claude-agent/sonnet |
| [ ] | Make `deploy-cloud-run.sh` deploy an immutable tag: add an `IMAGE_TAG` setting (default `latest`, so local use is unchanged) used for `--image`. Check that `scripts/build-docker-image.mjs` can push that tag. Update `platforms/gcp/cloud-run/README.md`. | claude-agent/sonnet |
| [ ] | Create `.github/workflows/deploy-cloud-run.yml`:<br>- `workflow_dispatch` with a `service` choice (`todo-service`, `iam-service`) and a `dry_run` boolean, `environment: production`, `permissions: contents: read, id-token: write`.<br>- `concurrency: deploy-<service>`, `cancel-in-progress: false`.<br>- Steps: setup, `google-github-actions/auth` with `workload_identity_provider` and `service_account` from repository variables, `google-github-actions/setup-gcloud`, Docker Buildx, then `deploy-cloud-run.sh --skip-secret-sync` with `PROJECT_ID`, `REGION`, `REPOSITORY` from variables and `IMAGE_TAG=${{ github.sha }}`.<br>- No JSON key anywhere. | claude-agent/opus |
| [ ] | Write the WIF setup steps the user runs once into `platforms/gcp/cloud-run/README.md`:<br>- pool and provider with an attribute condition that limits it to this repository and the `production` environment<br>- a deployer service account and the minimum roles `deploy-cloud-run.sh --skip-secret-sync` needs (read the script's `gcloud` calls to list them)<br>- `roles/iam.workloadIdentityUser` binding<br>Check each `gcloud` command with Context7 or Google's docs. | claude-agent/sonnet |
| [ ] | Write `docs/deploy-fly.md`: deploy the same `docker:build` image of `todo-service` to Fly.io (chosen as the non-GCP target; reason in the Decisions log). Cover `fly launch --no-deploy`, secrets with `fly secrets set`, `fly deploy --image`, health checks and MongoDB/Redis connection notes. Check every `fly` command with Context7 or Fly's docs. Add frontmatter, list it in `apps/docs/site-pages.json`, `docs/meta.json` (Guides) and `docs/platforms.md`, then run `node scripts/docs-lint.mjs`. | claude-agent/sonnet |
| [ ] | Update `docs/ci-cd.md` (CD section, required variables, rollback) and `docs/platforms.md`. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |

USER ACTION:
- GCP: run the WIF setup from the README (pool, provider, deployer service account, roles). Create the Artifact
  Registry repository, and the Secret Manager secrets `todo-service` references, once by hand (CI deploys with
  `--skip-secret-sync`).
- GitHub → Settings → Environments: create `production` with yourself as a required reviewer and deploy branch `main`
  only.
- Environment variables (not secrets; none are credentials): `GCP_WORKLOAD_IDENTITY_PROVIDER`,
  `GCP_DEPLOY_SERVICE_ACCOUNT`, `PROJECT_ID`, `REGION`, `REPOSITORY`.
- Approve the first real deploy in the environment gate.

## Phase 8: Package the kit for downstream projects, finish the docs, branch protection

**Value:** another stack project gets the same CI by syncing, without hand copying. The backlog and AGENTS.md describe
the CI that exists. `main` requires the new checks.
**Done when:**
- In a scratch project made with `node scripts/init-project.mjs` (in the scratchpad, never pushed), adding the kit
  paths to `stack-sync.json` and running `node scripts/sync-from-stack.mjs --dry-run` lists the `.github/` files with
  the scope rewritten. Its `ci.yml` passes `actionlint`.
- `node scripts/docs-lint.mjs` passes.
- `pnpm verify` passes.
- `gh api repos/:owner/:repo/branches/main/protection` shows the required checks.
- The final timing table is in `docs/ci-cd.md`.

| Done | Task | Model |
|---|---|---|
| [ ] | Make the reusable pieces project-neutral: no hard-coded `todo-ui`, `todo-service`, repository owner or domain inside `_*.yml` or `.github/actions/`. Each such value is an input with the stack's value passed from the entry workflow. | claude-agent/sonnet |
| [ ] | Check that `scripts/init-project.mjs` handles `.github/` correctly when it renames a fresh download: entry workflows keep working, and nothing references `ersanyamarya/gentlemans-stack`. Fix the script only if a rename is needed, and add a case to its tests if it has any. | claude-agent/sonnet |
| [ ] | Document the downstream recipe in `docs/ci-cd.md` and the `README.md` sync section:<br>- add `.github/actions` and `.github/workflows/_verify.yml`, `_budgets.yml` and `_security.yml` to `stack-sync.json` `paths`<br>- write your own `ci.yml`, `security.yml` and `docs.yml` callers (copy the stack's as a starting point)<br>- leave `dependabot.yml` project-owned<br>Also record why there is no `ci` Nx generator (Decisions log). | claude-agent/haiku |
| [ ] | Re-measure cold, warm and one-file-change times for every job on `main`, update the table in `docs/ci-cd.md`, and add a short "Nx Cloud (opt-in, not built)" note: what it would add, and that it needs `neverConnectToCloud` removed. | claude-agent/haiku |
| [ ] | Update `docs/backlog.md`: delete the "CI, CD and supply chain (not started)" section and add Built lines ("CI and caching", "Supply-chain checks", "Docs deploy to Pages", "Cloud Run CD", "todo-ui CSP") linking `docs/ci-cd.md`. Update the `AGENTS.md` "Keeping the docs current" table with a `docs/ci-cd.md` row ("A workflow, job, cache or required check changes") and the `.github/` layout rule under Conventions. Update `docs/overview.md`, `docs/stack-tooling.md` (GitHub Actions, the actions chosen) and `README.md` Commands. Run `node scripts/docs-lint.mjs`. | claude-agent/sonnet |
| [ ] | Delete `docs/ci-cd-facts.md`, move anything future developers need from it into `docs/ci-cd.md` or `docs/learnings.md`, and delete this plan file once the user agrees the work is finished. | claude-agent/haiku |

USER ACTION:
- Settings → Branches (or Rulesets) → `main`: require the status checks `verify`, `test`, `e2e`, `trail`, `gitleaks`,
  `audit`, `budgets` and `docs / build`. Use the exact names `gh pr checks` shows. Leave `flutter` and `stack-sync`
  optional, since path filters and the missing `stack-sync.json` skip them.
- Approve merging `ci-cd` into `main`.

## Out of scope

- Nx Cloud, remote caching services or distributed task execution (documented only).
- Self-hosted runners, custom runner images or a CI Docker base image.
- A `ci` Nx generator: sync-from-stack already carries kit files, and a generator would duplicate it.
- Automatic CD on every `main` push, preview environments per PR, and multi-region deploys.
- Mobile store builds and signing (`build-release`, `store-assets`) in CI.
- Release automation, changelogs, npm publishing and SBOM or provenance attestation.
- Moving the non-GCP guide into a `platforms/<cloud>` package with scripts.
- Renovate, unless Dependabot's catalog updates fail Phase 3's check.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-05 | Caching uses GitHub Actions cache only: pnpm store, `.nx/cache`, Playwright browsers, the mongodb-memory-server binary and Flutter/pub. Saves happen only on `main` pushes, to stay under the repo quota and avoid PR-scoped entries nobody else can read. No Nx Cloud, custom runner image or Docker base image. |
| 2026-12-05 | Scope is every item under "CI, CD and supply chain (not started)" in `docs/backlog.md`. |
| 2026-12-05 | One branch, `ci-cd`, for the whole plan. Pushes, PRs and the merge are asked for each time. |
| 2026-12-05 | Reusable layout: composite actions in `.github/actions/<name>/`, and `_`-prefixed `workflow_call` workflows at the top level of `.github/workflows/`. GitHub loads no subfolders, so there is no `templates/` folder. `.github/context-mode/` is gitignored local session stats and is left alone. |
| 2026-12-05 | `pnpm/setup` v3 over `pnpm/action-setup` plus `actions/setup-node`: one step installs pnpm 12 and Node 26 with no corepack, caches the store, and `save-cache` makes the restore-only PR rule easy. It needs `packageManager` in `package.json`, added in Phase 1. Revisit if the Phase 1 facts sheet finds a blocker. |
| 2026-12-05 | Dependabot over Renovate: built into GitHub with no app install, covers github-actions, and pnpm catalog support has been GA since 2025-02. Open dependabot-core issues report catalog edits being missed, and support for pnpm 12 is unconfirmed, so Phase 3 checks a real catalog PR and falls back to Renovate if it fails. |
| 2026-12-05 | `pnpm verify` runs whole (no tests inside it). Tests run separately as `nx affected -t test-ci`, and Flutter projects are excluded from both except in the path-filtered Flutter job. |
| 2026-12-05 | `sync-from-stack --check` cannot run in the stack itself: the script throws without `stack-sync.json`. The job is skipped by `hashFiles` here and runs in downstream projects, where it checks for hand edits without a stack checkout. |
| 2026-12-05 | The e2e uses `LOCAL_INFRA/docker-compose.yml` (`up --wait`) instead of a service container: the replica-set entrypoint and healthcheck already exist there, and service containers cannot override the entrypoint. |
| 2026-12-05 | CD is `workflow_dispatch` behind a `production` environment with a required reviewer, and WIF only. It deploys with `--skip-secret-sync` because the local-`.env` secret sync does not belong in CI, and uses an immutable SHA tag instead of `latest`. |
| 2026-12-05 | Fly.io as the non-GCP guide target: it runs the existing Docker image unchanged, and its CLI covers secrets and deploys in a few commands. A guide only, not a platform package. |
| 2026-12-05 | No `ci` generator. Downstream projects get `.github/actions` and `_*.yml` through `stack-sync.json` paths and own their entry workflows. |
| 2026-12-05 | This plan is not a docs-site page: it has frontmatter but is not in `apps/docs/site-pages.json`, so docs-lint does not check it. |
