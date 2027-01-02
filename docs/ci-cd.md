---
title: CI and CD
description: What GitHub Actions runs on every pull request, how the caches keep runs short, how the docs site and Cloud Run deploys work, and the reusable workflow kit other stack projects copy.
---

# CI and CD

## What it does

Every pull request runs the same gate: `pnpm verify` (typecheck, Biome, the IAM boundary check, the layer check, the scripts page check, builds), the affected
tests, the todo-ui end-to-end test against a real MongoDB, a size budget, Lighthouse and an axe scan. A Flutter job runs
only when mobile files change, and `trail check` compares the diff with the repo's learnings. A second workflow scans for
committed secrets and vulnerable dependencies. A push to `main` runs the same jobs, saves the caches and publishes the docs
site. A Cloud Run deploy is a manual workflow that waits for a reviewer.

## How it works

![A change passes the pre-commit and pre-push hooks, then ten required checks on a pull request, and reaches main; from there a docs change publishes the docs site, a version tag publishes the npm package, and a run by hand deploys to Cloud Run](diagrams/change-path.svg)

1. **On your machine**, the [git hooks](git-hooks.md) check each commit and push.
2. **On a pull request**, `ci.yml` and `security.yml` run ten required checks. GitHub blocks the merge until they pass.
3. **On `main`**, the same workflows run again and save the caches. A docs change also publishes this site.
4. **On a `v*` tag**, `release.yml` publishes the npm packages and creates the GitHub release.
5. **By hand**, `deploy-cloud-run.yml` deploys one service after a reviewer approves.

### Workflows

| File | Runs on | What it does |
| --- | --- | --- |
| `ci.yml` | pull request, push to `main` | Calls `_verify.yml` and `_budgets.yml`. |
| `security.yml` | pull request, push to `main`, Mondays | Calls `_security.yml`. |
| `docs.yml` | pull request and push to `main`, when docs or design-system files change | Builds the docs and Storybook, checks the docs links, and on `main` deploys both to GitHub Pages (Storybook at `/storybook/`). |
| `identity.yml` | pull request and push to `main`, when a file a generated project is made from changes | The stack only: generates a web product and an app product, each with and without the todo example, and checks them (`scripts/checks/check-identity.mjs`). An app project has two jobs: the checks, and its browser test. |
| `release.yml` | push of a tag `v<version>`; manual (rehearsal) | The `publish` job plans the release with `scripts/release/release-plan.mjs`, then typechecks, tests, builds and publishes every publishable package, with npm trusted publishing (no token). The `github-release` job waits until npm serves every tarball (`scripts/release/wait-for-tarballs.mjs`), then creates the release page from the root `CHANGELOG.md`. See [Releasing](#releasing). |
| `deploy-cloud-run.yml` | manual (`workflow_dispatch`) | Deploys one service to Cloud Run after approval. |
| `.github/dependabot.yml` | weekly | Grouped updates for the pnpm workspace (catalog included) and for GitHub Actions, composite actions included. Named groups first, then a catch-all for minor and patch bumps and one group for security updates, so a week's updates arrive as a few pull requests, not one per package. |

The reusable workflows start with `_` and are called from the entry workflows: GitHub loads workflows only from the top of
`.github/workflows/`, so there is no `templates/` folder. Shared steps live in two composite actions:
`.github/actions/setup` (pnpm, Node, install, cache restores) and `.github/actions/save-caches` (the saves).

### Releasing

One tag releases everything. All publishable packages share the stack's version and every one is published, also when nothing in
it changed, so a project upgrades them together with one number. A publishable package is an Nx project with the tag
`publish:npm`, a `build` target that writes `dist-npm/`, and a `package.json`.

One-time setup:

1. On npmjs.com, make sure the `@gentlemans-stack` scope is an npm user or organization you can publish under.
2. For each publishable package, on its npmjs.com page: Settings, Trusted Publisher, GitHub Actions. Enter the owner
   (`ersanyamarya`), the repository (`gentlemans-stack`) and the workflow filename (`release.yml`), and leave Environment
   empty. Check "Allow `npm publish`" (unchecked, the publisher may only stage) and leave "Allow `npm dist-tag`" unchecked: the
   workflow never runs it. There is no token and no repository secret: the `publish` job has `id-token: write`, and pnpm 12 trades GitHub's
   OIDC token for a short-lived publish token. A package must already exist on npm to have a trusted publisher, so a new
   package's first version is published by hand with `node scripts/release/first-publish.mjs --version <rc> --publish`
   (a release candidate such as `1.3.0-rc.0`, published with the `next` tag, in dependency order). The script only prints
   the plan without `--publish`, skips what is already on npm, stops at the first failure, and never reads a token: npm asks
   for two-factor approval in the terminal. After that, `node scripts/release/first-publish.mjs --trust` adds the workflow
   as trusted publisher of each new package with `npm trust github` (npm 11.15 or later); it finishes by listing each
   package's publishers and the time by which the tag must be pushed.
3. Optionally, on the same page, set Publishing access to "Require two-factor authentication and disallow tokens".

Each release:

1. `pnpm bump patch` (or `minor`, `major`) sets one version in the root and every workspace `package.json` and in the Flutter
   apps; `pnpm bump --dry-run` shows the plan.
2. Run the `release-prep` skill. It drafts the root `CHANGELOG.md` entry (the release page), which lists what changed, and
   one entry per package that changed. A package with no entry is still published. Headings are `## [1.2.0] - 2026-12-19` or `## 1.2.0`.
3. `node scripts/release/release-plan.mjs v1.2.0 --ref HEAD` shows what the release would do. Fix what it reports, then commit
   on a branch, open a pull request and merge it (`main` takes no direct pushes).
4. Check out the commit you will release (the branch commit, or the merge commit on `main`), free the ports and run
   `pnpm release:check` (see below).
5. On an up-to-date `main`, `git tag v1.2.0` and `git push origin v1.2.0`. The pre-push hook checks the tag first, and refuses
   one whose files `release:check` has not passed. Tag after the merge: a squash or rebase merge gives the release commit a new
   hash, and `release.yml` refuses a tag that is not on `main`.

#### The release check

`pnpm release:check` tests the committed `HEAD` the way a new user meets it. CI tests the stack, and this also tests what the
stack makes: 2.0.0 shipped although a new app project's tests failed without a `.env` and the Auth emulator.

It refuses a dirty tree, then clones `HEAD` into a temporary folder and there:

1. Runs `pnpm verify`, `pnpm test:scripts`, docs-lint, `pack-smoke` and `outside-smoke`.
2. Serves this commit's `@gentlemans-stack` packages from Verdaccio, then runs `check-identity.mjs` on each product variant in
   `identity.yml`. Each new project first runs its tests with no `.env`, no emulator, no MongoDB or Redis and a clean
   environment, then gets the usual checks. The app projects also get the browser test, which starts their own containers.
3. For a new web project and a new app project, runs the project's own `ci.yml` with act, one job at a time: `verify`,
   `packages`, `test`, `stack-sync`, and for the web project `e2e`, `budgets`. It lists what it skips: the `flutter` and
   `e2e-web` jobs (no Flutter SDK for Linux arm64; step 2 runs the same checks on your machine), `trail` (pull requests only),
   and the security, docs and deploy workflows (they need GitHub or Google Cloud). Lighthouse and
   artifact uploads are left out, because `act` cannot run those steps.
4. Records the commit and its tree in `.release-check.json`, which git ignores, only after a fully passing run. The tag is
   checked by tree, so a record of the branch commit counts for the merge commit on `main` with the same files.

The act jobs share their downloaded packages in the Docker volume `release-check-pnpm-store`; each still installs into
an empty project. Remove the volume to start clean.

A full run takes about an hour on an Apple silicon Mac (measured 2027-01-02).

Before you run it:

- Stop your services and containers yourself (`pnpm nx` servers, `docker compose -f LOCAL_INFRA/docker-compose.yml stop`):
  it refuses to start while ports 1025, 4200, 4444, 6379, 8025, 9099, 27017, 33001 or 33002 are in use, and never stops them
  for you. Start them again afterwards.
- Install `act`, Flutter, `chromedriver` and Java (the Auth emulator), keep Docker running and 8 GB of disk free.
- The containers it starts use the Compose project `release-check` or `identity-check`, never `gentlemans-stack`, and it fails if
  any container or volume of `gentlemans-stack` changed during a step.

`--only '<regex>'` runs the steps whose names match (`stack: verify`, `variant app`, `act web: test`) and records nothing.
`git push --no-verify` skips the tag check.

**Copied files.** A project made from the stack keeps its own copy of files such as workflows, config, the design system, the
email templates and `iam-service`, and takes later changes with `stack-scripts update`. The root changelog entry of a release
names the copied files it changed under `### Copied files`, security fixes first, each starting with `- Security:`. The update
command shows those lines as warnings.

What `release.yml` does with the tag:

- **Smoke** (`smoke` job, no publish permission, 30-minute limit): checks the release plan, then installs every `tag:publish:npm`
  package from its tarball (`pack-smoke`) and generates a project from the packed plugin (`outside-smoke`). Nothing is published
  unless this job passed. On pull requests, the `packages` job in `_verify.yml` runs the same smokes when a publishable package is affected.
- **Publish** (`publish` job, needs `smoke`, the only job with `id-token: write`): the tagged commit is on `main`; the tag, the root and every publishable `package.json` carry
  the same version; the root changelog has an entry for it; packages whose version is already
  on npm are skipped, so re-running a half-failed release publishes only what is missing.
- **Build and publish:** one `pnpm install`, then typecheck, test and build for the planned packages, then `nx release publish --projects`
  from each package's `dist-npm`. The build is its own step because `--projects` skips the build that `nx-release-publish`
  depends on.
- **GitHub release:** a second job with `contents: write` and no install creates the release from the root changelog entry
  (a version with a `-` is marked as a pre-release), only after the publish job succeeded.

To rehearse without a tag, run the workflow by hand (Actions, Release, Run workflow, a tag name such as `v1.2.0`): it plans,
builds and does a dry run, and publishes nothing. Locally, `act workflow_dispatch -W .github/workflows/release.yml -j publish -e event.json`
with `{"inputs":{"tag":"v1.2.0"}}` in `event.json` does the same (Docker running; about 5 minutes for the install; run one `act` at a time, a second
one removes the first one's container). `nx release publish` uses `pnpm publish` here. The rehearsal never reaches the OIDC exchange, which works only on GitHub.

To rehearse the publish and install steps, use a local [Verdaccio](https://verdaccio.org) registry. It serves our
packages only from what you publish to it (`.verdaccio/config.yml` does not proxy `@gentlemans-stack/*`) and fetches the
rest from npmjs.

1. In one terminal: `pnpm nx run source:local-registry`. It listens on port 4873 (the next free one if taken), keeps its
   packages in `tmp/local-registry/` and empties them at each start. It does not change your npm or yarn settings.
2. In a second terminal, point npm and pnpm at it with throwaway settings, so your own `~/.npmrc` and its tokens are never
   read:

   ```bash
   export REHEARSAL="$(mktemp -d)" && : > "$REHEARSAL/globalrc"
   export npm_config_userconfig="$REHEARSAL/npmrc" npm_config_globalconfig="$REHEARSAL/globalrc" npm_config_cache="$REHEARSAL/cache"
   export npm_config_registry=http://localhost:4873/ pnpm_config_registry=http://localhost:4873/ pnpm_config_store_dir="$REHEARSAL/store"
   npm adduser --auth-type=legacy   # any name and password; the account lives in tmp/local-registry/
   npm config get registry          # must print http://localhost:4873/ before you publish anything
   ```

3. Give it `brand-assets`, which npm already has and `mobile-app` asks for at the plugin's version: run
   `pnpm nx run brand-assets:build`, copy `tools/brand-assets/dist-npm` to `$REHEARSAL`, and there run `npm publish --tag next`
   once with the newest version npm has (`npm view @gentlemans-stack/brand-assets version`, asked before step 2) and once with the
   candidate (`npm pkg set version=<v>`). Without the older version,
   `first-publish` counts it as new and stops, because it has its own build.
4. `node scripts/release/first-publish.mjs --version <v> --publish`, where `<v>` is a candidate of the next version such as
   `1.5.0-rc.0`, then run it again: the second run publishes nothing.
5. Install from the registry in an empty folder outside the repo, and make a project from a copy of the candidate's files.
   Point only our scope at the registry first, because it cuts off large tarballs it proxies from npmjs and the install fails:

   ```bash
   unset npm_config_registry pnpm_config_registry
   echo "@gentlemans-stack:registry=http://localhost:4873/" >> "$REHEARSAL/npmrc"
   ```
6. Stop the registry, then delete `$REHEARSAL` and `tmp/local-registry/`.

Never run `first-publish --trust` in a rehearsal: trusted publishing exists only on npmjs.com.

### Pull-request jobs

| Job | Runs | Notes |
| --- | --- | --- |
| `verify` | `pnpm verify` | Typecheck, `ultracite check`, `check:iam-boundary`, `check:layers`, `check:scripts-doc`, every build, `sync-deploy-deps`. Tests are not part of it. The CI job then runs `pnpm test:scripts`, the `node:test` suites in `scripts/`, and `docs-lint`, which also checks the AI instructions: see [Checking the AI instructions](#checking-the-ai-instructions). |
| `test` | `pnpm nx affected -t test --exclude=tag:platform:flutter` | Domain specs start `MongoMemoryReplSet`, so the mongod binary is cached. Each package has a coverage minimum. On a pull request the job then runs `pnpm check:mutations`: see [Checking the tests](#checking-the-tests). |
| `e2e` | `pnpm nx e2e todo-ui`, then the CSP spec against the production build | MongoDB, Redis and Mailpit come from `LOCAL_INFRA/docker-compose.yml` (the `e2e-services` input); Playwright starts iam-service, todo-service and todo-ui. The run writes a throwaway `.env` and a random `E2E_PASSWORD`; a repository secret of that name overrides it. |
| `e2e-web` | `scripts/flutter/e2e-web.mjs <app>` inside the Firebase Auth emulator | Only where `e2e-web-project` is set, which `init-project --identity=firebase` does in place of `e2e` and `budgets`. |
| `changes` and `flutter` | `format-check`, `analyze` and `test` on `tag:platform:flutter` projects, then `generate-check` and `codegen-check` | Runs only when `apps/todo-mobile`, `scripts/flutter`, the design tokens or their generated files, the lockfile, the setup action or `_verify.yml` change. `generate-check` fails on a stale or hand-edited token output. `codegen-check` regenerates the API clients from the checked-in `schemes/` and every `build_runner` output, and fails if a Dart file under `lib/` changed. Both need the Dart SDK. |
| `trail` | `trail check --base origin/main` | Pull requests only. |
| `stack-sync` | `node scripts/project/sync-from-stack.mjs --check` | Does nothing in the stack itself: only a project synced from the stack has `stack-sync.json`. |
| `budgets` | `scripts/checks/check-bundle-size.mjs` (sizes, and no chunks that import each other), then Lighthouse CI | Budgets are in each app's `budget.json` and `lighthouserc.json`: `budgets` for `todo-ui`, and `site` for `todo-site`, which also runs `pnpm nx run todo-site:e2e` (axe and the security policy on the built pages). The report is uploaded as an artifact, and outside pull requests the build's source maps are too. |
| `gitleaks` | gitleaks over the new commits; the Monday run scans the whole history | `.gitleaks.toml` allow-lists one known false positive by path. `GITLEAKS_VERSION` pins 8.30.1, because the action's default ignores that list. |
| `audit` | `pnpm audit --prod --audit-level=high` | Fails on a high or critical advisory in production dependencies (`audit-blocking: true`). |
| `dependency-review` | `actions/dependency-review-action` | Pull requests only; fails on a new high advisory. |

`pnpm audit --prod --audit-level=high` reports no advisories today, so `security.yml` calls `_security.yml` with
`audit-blocking: true` and the `audit` job fails on a new high or critical one. Set it to `false` to report a warning only.

### Checking the tests

Passing tests can still miss a bug, so two checks look at the tests themselves.

- **Coverage minimum.** Each package's `vitest.config.mts` sets how much of its code the tests must run: 80%, or a lower number
  in the packages that are not there yet. A package below its minimum fails its `test` target.
- **Mutation check.** `pnpm check:mutations` breaks the lines you changed, one small way at a time (a `>` becomes `>=`, a
  condition becomes `false`), and runs the package's tests against each break. A break that no test notices is listed with its
  file and line. The check fails when more than 2 breaks go unnoticed and the tests catch under 70% of them.

The mutation check covers `connectors/`, `domains/`, `libs/`, `models/`, `services/` and `platforms/`, without specs, `main.ts`
and `src/lib/config/`. The web app, the design system and the tools have only the coverage minimum. It ignores text changes, and
code that runs once when a module loads. A change that touches none of this passes in a second.

When it fails, add a test that fails for the listed break. Some breaks change nothing anyone could see, such as removing a check
that a later one repeats. Put `// Stryker disable next-line all: <reason>` above such a line. To check a whole package, name its
folder: `pnpm check:mutations libs/auth`. To run one spec without the coverage minimum, add `--coverage.enabled=false`.

### Checking the AI instructions

Agents follow the skills in `.claude/skills`, so a wrong skill produces wrong code. Two checks cover them.

- **On every pull request, free.** `docs-lint` fails when a skill, `AGENTS.md` or `CLAUDE.md` names a repo path, link, script or Nx
  target that does not exist, when a skill's frontmatter is invalid, or when a skill has no trigger case.
- **By hand, with real model calls.** `pnpm eval:skills` gives Claude requests in a user's words and checks that it opens the right
  skill and follows it. It uses Claude Code's own `claude plugin eval`. Run it for a skill after you change it.

The second check does not run in CI: it would need an API key as a repository secret, and every pull request would cost money. The
cases and how to add one are in `.claude/evals/README.md`. They do not load `AGENTS.md`, so only the first check covers that file.

### Human review

Automated checks do not say whether a change is the right one, so each pull request shows a person where to start.

- **The template** (`.github/pull_request_template.md`) asks why, where to look, and what was not checked.
- **The review focus report** (`pnpm review:focus`) lists silenced lint, type, mutation and test checks, changed coverage
  minimums and deleted tests, then changed pipelines, sign-in code, public API, AI instructions and dependencies. CI writes it
  from the diff into the summary of the `test` job. It never fails a build. The watched paths are in
  `scripts/lib/review-focus.mjs`; add your own there.
- **`CODEOWNERS`** asks for a review. The ruleset does not require the approval, because a sole maintainer cannot approve their
  own pull request. With a second maintainer, turn on required approval from code owners.

A pull request can change the report script itself, which then shows under "Checks and pipelines".

### Protecting main

A GitHub ruleset named "Protect main" (Settings, Rules, Rulesets) blocks direct pushes, force pushes and deletion on `main`,
with no bypass. A pull request needs no approval, but every job in the table above except `stack-sync` must pass. GitHub counts
a skipped job, such as `flutter` when no mobile file changed, as passed. The ruleset lists the checks by name (`verify / test`),
so renaming a job or adding one means updating the ruleset too, or pull requests wait for a check that never reports. A
repository made from the stack does not inherit it: create one there.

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
- **mongod is downloaded before the tests.** Spec files that start together race for the download's lock file, so the setup
  action downloads it once, and so does the `publish` job, which restores no mongod cache.
- **System packages are not cached.** Playwright's `install-deps` runs on every e2e job.
- **Affected tests.** `nrwl/nx-set-shas` exports the base and head commits, so `nx affected` tests only what a pull
  request touches.
- **Concurrency.** A new push to a pull request cancels the run it replaces. A run on `main` that has started always
  finishes, so a cache save or a deploy is never cut off; a run still waiting in the queue can be replaced by a newer one.
- **Nx Cloud is an opt-in, not built.** It would add a shared remote cache and distributed tasks. Turning it on means
  removing `neverConnectToCloud` from `nx.json` and adding an access token secret.

### Timings

Seconds per job on GitHub-hosted `ubuntu-latest`, over the last six runs on `main` (2026-12-23).

| Job | Seconds |
| --- | --- |
| verify | 95 to 146 |
| test | 24 to 101 |
| e2e | 166 to 192 |
| flutter (when it runs) | 77 to 93 |
| budgets | 52 to 85 |

The caches work (the pnpm store, the Nx cache, Playwright and Flutter restore), but they save little wall time. Most of each
job is work Nx does not cache: `ultracite check`, the Vite builds and the e2e itself. `test` varies the most, because it runs
only the affected projects. Making more of `pnpm verify` cacheable is the way to shorten it; see the roadmap.

### The docs site

`docs.yml` builds the site with `pnpm docs:check-links` and, on `main`, uploads `apps/docs/dist/client` as a Pages artifact
and deploys it. The same job also builds the design system's Storybook (`design-system:build-storybook`) and copies it into the artifact
at `/storybook/` and writes the sitemap again so it lists that page, so it is served from the docs domain (the landing page and the docs navigation link to it, and its logo links back to the site); a change under `ui-libs/design-system/` triggers the workflow. The Microsoft Clarity project ID comes from the repository variable `VITE_CLARITY_ID`. In Settings, Pages,
the source must be GitHub Actions and the custom domain `gentlemans-stack.sanyamarya.com` is set there (the artifact needs
no `CNAME` file).

### Deploying to Cloud Run

`deploy-cloud-run.yml` does nothing until the repository variable `CLOUD_RUN_DEPLOY_ENABLED` is `true`. It runs by hand from the Actions tab with a `service` and a `dry_run` switch (on by default). The job
uses the `production` environment, which needs a reviewer's approval, and signs in with Workload Identity Federation: no
key file exists. The image is tagged with the commit SHA, so every deploy is a revision you can return to. The
one-time Google Cloud setup, the variables the workflow reads and the rollback commands are in the
[Cloud Run README](../platforms/gcp/cloud-run/README.md#deploying-from-github-actions). [Deploy to Fly.io (example)](deploy-fly.md)
shows the same image on a non-Google host; it is an example only, not a supported target.

### Using the kit in another project

A project made by `init-project` already has these files, and `stack-scripts update` brings their later changes
([upgrading](upgrading.md)). The files that make up the kit are `.github/actions/` and the three `_*.yml` workflows. Copy them
into any other project. Copying with `sync-from-stack` is deprecated from 1.3.0; in a project that still syncs,
add them to `stack-sync.json` `paths`, then write your own `ci.yml`, `security.yml` and `docs.yml` callers (copy the
stack's as a starting point), and keep `dependabot.yml` project-owned. The reusable pieces take the Nx project as an input
(`e2e-project`, `app`), and `init-project.mjs` renames `todo-ui` in every workflow when it renames the app. The e2e job
assumes the Nx project name equals its folder under `apps/`. `docs.yml` is removed with the docs site.

## Run the pipelines on your machine

[act](https://github.com/nektos/act) runs these workflows in Docker on your machine, so a broken job shows up before you push.
Install it with `brew install act` (other systems: see its README) and keep Docker running. `.actrc` picks the runner image. On an
Apple silicon Mac, add `--container-architecture linux/arm64`.

```bash
act -l pull_request                                                # the jobs a pull request runs
act pull_request -W .github/workflows/docs.yml -j build            # one job: here the docs site build
act pull_request -W .github/workflows/ci.yml -j site               # the website's budgets and browser checks
```

If `act` finds no Docker (OrbStack, Colima), point it there first:
`export DOCKER_HOST=$(docker context inspect -f '{{.Endpoints.docker.Host}}')`.

- **Your own containers are at risk.** `act` uses your Docker, and the jobs that start `LOCAL_INFRA` (end to end tests, which `-j verify` includes) use the same
  Compose project as `pnpm infra:up`: they take over your database and `down` your containers at the end. Stop your services and
  expect to run `pnpm infra:up` again, or skip those jobs.
- Run one `act` at a time: a second one removes the first one's container.
- The first run downloads the runner image and installs every dependency, which needs several GB of free disk.
- macOS and Windows jobs, OIDC (publishing and cloud deploys) and GitHub's caches do not work locally. A green `act` run is not
  a green pipeline.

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
- Never lower a coverage minimum or the mutation limits to make a pull request pass. Add the test.
- Never give a `pull_request` workflow deploy credentials, and never use `pull_request_target`.
- Keep `permissions: contents: read` at the top of every workflow and widen it per job.
- Never put a credential in a workflow file: variables hold names and IDs, secrets hold values.
