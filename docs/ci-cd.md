---
title: CI and CD
description: What GitHub Actions runs on every pull request, how the caches keep runs short, how the docs site and Cloud Run deploys work, and the reusable workflow kit other stack projects copy.
---

# CI and CD

## What it does

Every pull request runs the same gate: `pnpm verify` (typecheck, Biome, the IAM boundary check, builds), the affected
tests, the todo-ui end-to-end test against a real MongoDB, a size budget, Lighthouse and an axe scan. A Flutter job runs
only when mobile files change, and `trail check` compares the diff with the repo's learnings. A second workflow scans for
committed secrets and vulnerable dependencies. A push to `main` runs the same jobs, saves the caches and publishes the docs
site. A Cloud Run deploy is a manual workflow that waits for a reviewer.

## How it works

### Workflows

| File | Runs on | What it does |
| --- | --- | --- |
| `ci.yml` | pull request, push to `main` | Calls `_verify.yml` and `_budgets.yml`. |
| `security.yml` | pull request, push to `main`, Mondays | Calls `_security.yml`. |
| `docs.yml` | pull request and push to `main`, when docs or design-system files change | Builds the docs and Storybook, checks the docs links, and on `main` deploys both to GitHub Pages (Storybook at `/storybook/`). |
| `publish-image-gen-tools.yml` | push of a tag `image-gen-tools-v<version>` | Checks the tag against `tools/image-gen-tools/package.json`, runs its typecheck and tests, then publishes it to npm with the `NPM_TOKEN` secret. |
| `deploy-cloud-run.yml` | manual (`workflow_dispatch`) | Deploys one service to Cloud Run after approval. |
| `.github/dependabot.yml` | weekly | Grouped updates for the pnpm workspace (catalog included) and for GitHub Actions. Named groups first, then a catch-all for minor and patch bumps and one group for security updates, so a week's updates arrive as a few pull requests, not one per package. |

The reusable workflows start with `_` and are called from the entry workflows: GitHub loads workflows only from the top of
`.github/workflows/`, so there is no `templates/` folder. Shared steps live in two composite actions:
`.github/actions/setup` (pnpm, Node, install, cache restores) and `.github/actions/save-caches` (the saves).

### Publishing image-gen-tools

`publish-image-gen-tools.yml` publishes `@gentlemans-stack/image-gen-tools` when a tag `image-gen-tools-v<version>` is pushed.

One-time setup:

1. On npmjs.com, make sure the `@gentlemans-stack` scope is an npm user or organization you can publish under.
2. Create the token: avatar, Access Tokens, Generate New Token, Granular Access Token. Give it a name, set an expiry, check
   Bypass two-factor authentication (a CI run cannot answer a 2FA prompt), and under Packages and scopes choose Read and write
   for the `@gentlemans-stack` scope. Copy the token; npm shows it once.
3. Add it to GitHub: the repository, Settings, Secrets and variables, Actions, New repository secret, name `NPM_TOKEN`
   (or `gh secret set NPM_TOKEN`, which prompts for the value).

Each release:

1. Set `version` in `tools/image-gen-tools/package.json` and move the `Unreleased` notes in `CHANGELOG.md` under it.
2. Run `pnpm verify`, then commit.
3. `git tag image-gen-tools-v<version>` and `git push origin image-gen-tools-v<version>`.

The job fails before it publishes if the tag and `package.json` disagree. `pnpm nx run image-gen-tools:publish-npm` (no
configuration) runs `npm publish --dry-run` locally. Once the package exists on npm, npm's trusted publishing (OIDC) can replace
the token; it needs npm CLI 11.5.1 or later and is set up on the package's settings page.

### Pull-request jobs

| Job | Runs | Notes |
| --- | --- | --- |
| `verify` | `pnpm verify` | Typecheck, `ultracite check`, `check:iam-boundary`, every build, `sync-deploy-deps`. Tests are not part of it. |
| `test` | `pnpm nx affected -t test --exclude=tag:platform:flutter` | Domain specs start `MongoMemoryReplSet`, so the mongod binary is cached. |
| `e2e` | `pnpm nx e2e todo-ui`, then the CSP spec against the production build | MongoDB and Redis come from `LOCAL_INFRA/docker-compose.yml`; Playwright starts iam-service, todo-service and todo-ui. The run writes a throwaway `.env` and a random `E2E_PASSWORD`; a repository secret of that name overrides it. |
| `changes` and `flutter` | `format-check`, `analyze` and `test` on `tag:platform:flutter` projects | Runs only when `apps/todo-mobile`, the design tokens or the lockfile change. |
| `trail` | `trail check --base origin/main` | Pull requests only. |
| `stack-sync` | `node scripts/sync-from-stack.mjs --check` | Does nothing in the stack itself: only a project synced from the stack has `stack-sync.json`. |
| `budgets` | `scripts/check-bundle-size.mjs`, then Lighthouse CI | Budgets are in `apps/todo-ui/budget.json` and `lighthouserc.json`; the report is uploaded as an artifact. |
| `gitleaks` | gitleaks over the whole history | `.gitleaks.toml` allow-lists one known false positive by path. |
| `audit` | `pnpm audit --prod --audit-level=high` | Fails on a high or critical advisory in production dependencies (`audit-blocking: true`). |
| `dependency-review` | `actions/dependency-review-action` | Pull requests only; fails on a new high advisory. |

`pnpm audit --prod --audit-level=high` reports no advisories today, so `security.yml` calls `_security.yml` with
`audit-blocking: true` and the `audit` job fails on a new high or critical one. Set it to `false` to report a warning only.

### Caching

Everything is cached with GitHub Actions cache. There is no custom runner image, no Docker base image for CI and no Nx
Cloud.

| What | Path | Key | Saved when |
| --- | --- | --- | --- |
| pnpm store and pnpm binary | managed by `pnpm/setup` | lockfile hash | push to `main`, from the `verify` job only (a copy is about 400 MB) |
| Nx local cache | `.nx/cache` (`NX_CACHE_DIRECTORY` points Nx 23 there; its default is under `~/.nx`) | `nx-<os>-<job>-<lockfile hash>-<sha>`, restored by prefix, one entry per job | push to `main` |
| Playwright browsers | `~/.cache/ms-playwright` | `pw-<os>-<@playwright/test version>` | push to `main` |
| mongod binary | `~/.cache/mongodb-binaries` (`MONGOMS_DOWNLOAD_DIR`) | `mongoms-<os>-<mongodb-memory-server version>` | push to `main` |
| Flutter SDK and pub cache | by `subosito/flutter-action` | the action's own key | the action decides |

- **Restore everywhere, save only on the default branch.** A pull request's caches cannot be read by other pull requests,
  so saving them only adds eviction pressure on the repository's quota. The `save-caches` action does nothing except on a
  push to the default branch, and `pnpm/setup` gets `save-cache` false everywhere else.
- **System packages are not cached.** Playwright's `install-deps` runs on every e2e job.
- **Affected tests.** `nrwl/nx-set-shas` exports the base and head commits, so `nx affected` tests only what a pull
  request touches.
- **Concurrency.** A new push to a pull request cancels the run it replaces. Runs on `main` always finish, so a cache save
  or a deploy is never cut off.
- **Nx Cloud is an opt-in, not built.** It would add a shared remote cache and distributed tasks. Turning it on means
  removing `neverConnectToCloud` from `nx.json` and adding an access token secret.

### Timings

Seconds per job on GitHub-hosted `ubuntu-latest`, measured on `main`. "First run" had no caches at all. "Rerun" is the same
commit run again with every cache in place.

| Job | First run | Rerun, caches warm |
| --- | --- | --- |
| verify | 92 | 108 |
| test | 104 | 29 |
| e2e | 137 | 159 |
| flutter | 143 | 104 |
| budgets | 96 | 89 |

What this says: the caches work (the pnpm store, the Nx cache, Playwright and Flutter restore on the rerun), but they save
little wall time. Installing is about 15 to 45 seconds with a warm store, and the rest of each job is work Nx does not
cache: `ultracite check`, the Vite builds and the e2e itself. Only `test` got much faster, because it runs just the affected
projects. Making more of `pnpm verify` cacheable is the way to shorten it further; see the roadmap.

### The docs site

`docs.yml` builds the site with `pnpm docs:check-links` and, on `main`, uploads `apps/docs/dist/client` as a Pages artifact
and deploys it. The same job also builds the design system's Storybook (`design-system:build-storybook`) and copies it into the artifact
at `/storybook/` and writes the sitemap again so it lists that page, so it is served from the docs domain (the landing page and the docs navigation link to it, and its logo links back to the site); a change under `ui-libs/design-system/` triggers the workflow. The Microsoft Clarity project ID comes from the repository variable `VITE_CLARITY_ID`. In Settings, Pages,
the source must be GitHub Actions and the custom domain `gentlemans-stack.sanyamarya.com` is set there (the artifact needs
no `CNAME` file). The old manual `pnpm docs:deploy` script is gone; the `gh-pages` branch is left in place as a rollback and can be deleted.

### Deploying to Cloud Run

`deploy-cloud-run.yml` does nothing until the repository variable `CLOUD_RUN_DEPLOY_ENABLED` is `true`. It runs by hand from the Actions tab with a `service` and a `dry_run` switch (on by default). The job
uses the `production` environment, which needs a reviewer's approval, and signs in with Workload Identity Federation: no
key file exists. The image is tagged with the commit SHA, so every deploy is a revision you can return to. The
one-time Google Cloud setup, the variables the workflow reads and the rollback commands are in the
[Cloud Run README](../platforms/gcp/cloud-run/README.md#deploying-from-github-actions). [Deploy to Fly.io (example)](deploy-fly.md)
shows the same image on a non-Google host; it is an example only, not a supported target.

### Using the kit in another project

The files that make up the kit are `.github/actions/` and the three `_*.yml` workflows. In a project synced from the stack,
add them to `stack-sync.json` `paths`, then write your own `ci.yml`, `security.yml` and `docs.yml` callers (copy the
stack's as a starting point), and keep `dependabot.yml` project-owned. The reusable pieces take the Nx project as an input
(`e2e-project`, `app`), and `init-project.mjs` renames `todo-ui` in every workflow when it renames the app. The e2e job
assumes the Nx project name equals its folder under `apps/`. `docs.yml` is removed with the docs site.

## Why it's this way

- Restore-only caches on pull requests keep the 10 GB repository quota for the entries that other runs actually read.
- `pnpm/setup` installs pnpm and Node in one step, with no corepack (Node 26 no longer ships it).
- Thin entry workflows over reusable ones let another project keep its own triggers and still share the logic.
- Cloud Run deploys are manual and approval-gated so a merge never spends money on its own.

## In the code

- The pnpm version in the `setup` action must equal `PNPM_VERSION` in the service Dockerfiles, and the Flutter version
  there must equal the one in `apps/todo-mobile/README.md`.
- Check workflow files with `actionlint` before pushing.

## Rules

- Change a workflow, a job, a cache or a required check, and update this page in the same change.
- Never give a `pull_request` workflow deploy credentials, and never use `pull_request_target`.
- Keep `permissions: contents: read` at the top of every workflow and widen it per job.
- Never put a credential in a workflow file: variables hold names and IDs, secrets hold values.
