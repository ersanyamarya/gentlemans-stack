---
title: Scripts
description: Every script under scripts/, what it does, how to run it and what calls it, built from the comment at the top of each script.
---

# Scripts

Every script under `scripts/` is plain Node (`.mjs`). Run it with `node <path>`, through the `pnpm` or Nx target named under
"Used by", or with `--help` to see its options. A script that changes files takes `--dry-run` when a dry run makes sense.

This page is generated from the comment at the top of each script. Edit that comment, then run `pnpm docs:scripts`;
`pnpm verify` fails when the page is out of date.

## All scripts

| Group | Script | What it does |
| ----- | ------ | ------------ |
| Checks | [`check-built-links.mjs`](#scriptscheckscheck-built-linksmjs) | Fail when a built docs site has an internal link or asset that would answer 404 on GitHub Pages. |
|  | [`check-bundle-size.mjs`](#scriptscheckscheck-bundle-sizemjs) | Check an app's built files: the gzip size budget, and no chunks that import each other. |
|  | [`check-iam-boundary.mjs`](#scriptscheckscheck-iam-boundarymjs) | Fail when code outside `services/iam-service` reads Better Auth's collections. |
|  | [`check-identity.mjs`](#scriptscheckscheck-identitymjs) | Prove that `init-project` gives a working project for each sign-in: `better-auth` makes the web product and `firebase` the app
product. It copies this checkout to a temporary folder, publishes its
packages to a registry on this machine, run init-project there, then verify, test, lint the docs and check that nothing of
the other identity and no source of a published package is left. The web product (Better Auth) must also name no Flutter
and have current token outputs. With `--no-sign-in` it must also name no sign-in or workspaces. The app product must keep
its Flutter app and site with the ids of `--org-id`, pass `flutter analyze` and build its site; its tests run with the Auth
emulator, and the Flutter web app is built and browser-tested. |
|  | [`check-mutations.mjs`](#scriptscheckscheck-mutationsmjs) | Check that the tests notice when the code a change touches breaks. |
|  | [`docs-lint.mjs`](#scriptschecksdocs-lintmjs) | Check that the docs keep the shared shape. |
|  | [`review-focus.mjs`](#scriptschecksreview-focusmjs) | List what a person should read first in a change: silenced or loosened checks, sign-in and public API code, AI instructions
and dependencies. |
|  | [`scripts-doc.mjs`](#scriptschecksscripts-docmjs) | Build `docs/scripts.md`, the docs page that lists every script, from the comment at the top of each script. |
|  | [`serve-static.mjs`](#scriptschecksserve-staticmjs) | Serve a static build under a base path the way GitHub Pages does. |
| Local infrastructure | [`mongo-users.mjs`](#scriptsinframongo-usersmjs) | Creates the two MongoDB users a deployment needs, so only iam-service can read the sign-in database. |
|  | [`worktree-env.mjs`](#scriptsinfraworktree-envmjs) | Give a git worktree its own `.env`, so it can run the app and the e2e tests next to the other worktrees. |
| Release | [`build-package.mjs`](#scriptsreleasebuild-packagemjs) | Build one workspace package into its `dist-npm/` folder, ready to publish to npm. |
|  | [`bump-version.mjs`](#scriptsreleasebump-versionmjs) | Bump one version across the monorepo in lockstep. |
|  | [`first-publish.mjs`](#scriptsreleasefirst-publishmjs) | Put new package names on npm by hand, once, and give each a trusted publisher. |
|  | [`pack-smoke.mjs`](#scriptsreleasepack-smokemjs) | Install a built package from tarballs in an empty project, to prove it works outside the monorepo. |
|  | [`release-check-lib.mjs`](#scriptsreleaserelease-check-libmjs) | The logic of `release-check.mjs` that needs no Docker or network: the product variants, the clean environment of a new user,
the precondition checks, and the edits that make a generated project's workflows runnable with act. |
|  | [`release-check.mjs`](#scriptsreleaserelease-checkmjs) | Check HEAD the way a new user would meet it, then record it so its release tag can be pushed. It clones HEAD into a temporary
folder and there runs the stack's gates, makes every product variant with `check-identity.mjs` (tests first with no `.env`, no
emulator and no infrastructure), and runs a fresh web and app project's own CI with act. It never stops your containers or
servers: free the ports first. It belongs to the stack: init-project removes it. |
|  | [`release-plan.mjs`](#scriptsreleaserelease-planmjs) | Check that a release tag is ready to publish and say which packages it publishes. |
|  | [`release-record.mjs`](#scriptsreleaserelease-recordmjs) | The record `release-check.mjs` writes when a commit passes, and the pre-push tag check reads. It is keyed by the tree, not the
commit: the release tag is on a merge commit on main whose tree equals the tested branch commit's. |
|  | [`wait-for-tarballs.mjs`](#scriptsreleasewait-for-tarballsmjs) | Wait until npm serves the tarball of every publishable package of a release tag. |
| Docker | [`build-docker-image.mjs`](#scriptsdockerbuild-docker-imagemjs) | Build, and optionally push, a service's Docker image. |
|  | [`run-docker-image.mjs`](#scriptsdockerrun-docker-imagemjs) | Run a service's Docker image locally. |
|  | [`sync-bundle-dependencies.mjs`](#scriptsdockersync-bundle-dependenciesmjs) | Keep a deployable project's `package.json` dependencies equal to what its build output actually requires. |
| Websites | [`prepare-static-deploy.mjs`](#scriptswebprepare-static-deploymjs) | Writes `build/deploy/nginx.conf` for a prerendered website: the security policy is made from the built pages and from the
same VITE_ settings they were built with. Build the app first. Usage: node scripts/web/prepare-static-deploy.mjs <app> |
| Project setup | [`init-project.mjs`](#scriptsprojectinit-projectmjs) | Turn a fresh download of the stack into your own project. |
|  | [`sync-from-stack.mjs`](#scriptsprojectsync-from-stackmjs) | Copy the stack's kit paths into a project that follows the stack. |
|  | [`sync-skills.mjs`](#scriptsprojectsync-skillsmjs) | Copy the stack's agent skills into this project's `.claude/skills`, as `stack-scripts skills`. A lock file records what was
copied, so an update never overwrites a skill file the project edited, and never touches the project's own skills. |
|  | [`update-from-stack.mjs`](#scriptsprojectupdate-from-stackmjs) | Take later stack changes to the files a project copied from the stack, keeping the project's own edits. |
| Error reporting | [`decode-stack.mjs`](#scriptsobservabilitydecode-stackmjs) | Turns a minified production stack back into original files and lines. |
|  | [`keep-source-maps.mjs`](#scriptsobservabilitykeep-source-mapsmjs) | Moves a web build's source maps out of the public folder, so they are never served. |
|  | [`shoot-dashboards.mjs`](#scriptsobservabilityshoot-dashboardsmjs) | Takes the Grafana dashboard screenshots shown in the docs. |
| Flutter | [`build-bundles.mjs`](#scriptsflutterbuild-bundlesmjs) | Build the release store artifacts of a Flutter app. |
|  | [`build-check.mjs`](#scriptsflutterbuild-checkmjs) | Debug-build every platform a Flutter app has, to prove it still compiles. |
|  | [`build-release.mjs`](#scriptsflutterbuild-releasemjs) | Build, install and launch a release build of a Flutter app on every connected device. |
|  | [`bundle-fonts.mjs`](#scriptsflutterbundle-fontsmjs) | Replace the `google_fonts` package with fonts bundled in a Flutter app. |
|  | [`codegen.mjs`](#scriptsfluttercodegenmjs) | Regenerate a Flutter app's Dart code once, without a backend. |
|  | [`e2e-sync.mjs`](#scriptsfluttere2e-syncmjs) | Run todo-mobile's sync engine against the real services. Starts its own MongoDB and Redis containers and Auth emulator
on free ports, builds iam-service (Firebase sign-in) and todo-service, runs `test_live/sync_live_test.dart`, sends a
create from another origin in headless Chrome, and stops everything. It reads no `.env` and leaves `pnpm infra:up` and
services you have running alone, but it rewrites both services' `dist` folders: stop a watching `serve` first.
Needs Docker, Java, Flutter and Google Chrome (or `CHROME_BIN`). |
|  | [`e2e-web.mjs`](#scriptsfluttere2e-webmjs) | Run a Flutter app's browser test with everything it talks to: builds and starts iam-service and todo-service, starts
chromedriver, runs the app's `e2e-web` target and stops them. MongoDB, Redis and the Auth emulator must be up, and the
repository root needs a `.env`. |
|  | [`filter-app-spec.mjs`](#scriptsflutterfilter-app-specmjs) | Write an OpenAPI document without the website-only parts. |
|  | [`firebase-setup.mjs`](#scriptsflutterfirebase-setupmjs) | Connect a Flutter app to your Firebase project: register its platforms, add the Android debug SHA-1 and turn on email and
Google sign-in. Safe to run again: it finds what is already registered. |
|  | [`generate-assets.mjs`](#scriptsfluttergenerate-assetsmjs) | Regenerate a Flutter app's launcher icons and native splash screens from its artwork. |
|  | [`prepare-web-deploy.mjs`](#scriptsflutterprepare-web-deploymjs) | Build a Flutter app's web release for deployment, and write the nginx headers that go with it. |
|  | [`rename-app.mjs`](#scriptsflutterrename-appmjs) | Set a Flutter app's display name on every platform folder it has. |
|  | [`run-all.mjs`](#scriptsflutterrun-allmjs) | Build, install and launch a debug build of a Flutter app on every connected device. |
|  | [`sync-api-schema.mjs`](#scriptsfluttersync-api-schemamjs) | Fetch the backend OpenAPI documents a Flutter app reads and write them into the app. |
| Agent hooks | [`flutter-stop.mjs`](#scriptsagent-hooksflutter-stopmjs) | Claude Code Stop hook that tidies the Flutter code an agent just changed. |

## Checks

Fail-fast checks that run in the git hooks and in CI.

### `scripts/checks/check-built-links.mjs`

Fail when a built docs site has an internal link or asset that would answer 404 on GitHub Pages.

Walks the build output and reports a missing file or folder index, a path outside the base path, or a `#hash` with no matching
id on the target page. External links are not checked. Run it after `pnpm docs:build`.

```bash
node scripts/checks/check-built-links.mjs [dist-dir] [base-path]
```

**Used by:** `pnpm docs:check-links`, which builds first. The docs-site generator copies it into new docs sites.

### `scripts/checks/check-bundle-size.mjs`

Check an app's built files: the gzip size budget, and no chunks that import each other.

Reads `apps/<app>/budget.json` (`{ dir, budgets: [{ name, glob, maxGzipKb, scope? }] }`, where `dir` is relative to the app).
`scope` is `total` (the default: the files that match the glob are summed) or `each` (every file has its own limit).

```bash
node scripts/checks/check-bundle-size.mjs <app>
```

**Used by:** the budgets job of `.github/workflows/_budgets.yml`.

### `scripts/checks/check-iam-boundary.mjs`

Fail when code outside `services/iam-service` reads Better Auth's collections.

The collections are user, session, account, verification, twoFactor and passkey. Every other service asks IAM who the caller
is instead (see `docs/identity.md`).

```bash
node scripts/checks/check-iam-boundary.mjs [root]
```

**Used by:** `pnpm check:iam-boundary`, which `pnpm verify` runs.

### `scripts/checks/check-identity.mjs`

Prove that `init-project` gives a working project for each sign-in: `better-auth` makes the web product and `firebase` the app
product. It copies this checkout to a temporary folder, publishes its
packages to a registry on this machine, run init-project there, then verify, test, lint the docs and check that nothing of
the other identity and no source of a published package is left. The web product (Better Auth) must also name no Flutter
and have current token outputs. With `--no-sign-in` it must also name no sign-in or workspaces. The app product must keep
its Flutter app and site with the ids of `--org-id`, pass `flutter analyze` and build its site; its tests run with the Auth
emulator, and the Flutter web app is built and browser-tested.

Needs pnpm, for Firebase Flutter, and for the Firebase browser test Docker (or `--no-infra` with MongoDB and Redis already up) and
chromedriver. `--no-browser` and `--browser-only` are the two halves of the app product's run, which CI runs as two jobs to
stay inside their time limit. It belongs to the stack: init-project removes it.

```bash
node scripts/checks/check-identity.mjs --identity <better-auth|firebase> [--drop-example] [--workspace-name <w>] [--no-sign-in]
```

**Used by:** `.github/workflows/identity.yml`, `release-check.mjs`, and you before changing what an identity keeps.

### `scripts/checks/check-mutations.mjs`

Check that the tests notice when the code a change touches breaks.

Takes the lines changed since `--base` (default `origin/main`), uncommitted and new files included, breaks them one small way
at a time with Stryker, and runs the package's tests against each break. Fails when more than 2 breaks go unnoticed and the
tests catch under 70%. Covers `connectors/`, `domains/`, `libs/`, `models/`, `services/` and `platforms/`. Name package folders
to check their whole source instead.

```bash
node scripts/checks/check-mutations.mjs [--base <ref>] [package folder...]
```

**Used by:** `pnpm check:mutations` and the test job of `.github/workflows/_verify.yml`, on pull requests.

### `scripts/checks/docs-lint.mjs`

Check that the docs keep the shared shape.

Checks the required headings in order (`docs/DOC_TEMPLATE.md`), that relative links resolve, and that the `pnpm` and `node`
commands the docs mention still exist. Pages listed in an `apps/<app>/site-pages.json` also need frontmatter with `title` and
`description`, and every item heading in `docs/backlog.md` must end in `(built)`, `(planned)` or `(not started)`.

Reads the AI instructions too (`AGENTS.md`, `CLAUDE.md` and `.claude/skills`): the repo paths they name must exist, and each
skill needs valid frontmatter and a trigger case in `.claude/evals`.

```bash
node scripts/checks/docs-lint.mjs [root]
```

**Used by:** the pre-commit hook when markdown is staged, the `verify` job on pull requests, and the Docs workflow.

### `scripts/checks/review-focus.mjs`

List what a person should read first in a change: silenced or loosened checks, sign-in and public API code, AI instructions
and dependencies.

Compares with `--base` (default `origin/main`), uncommitted and new files included, and prints Markdown. It only reports and
never fails on what it finds.

```bash
node scripts/checks/review-focus.mjs [--base <ref>]
```

**Used by:** `pnpm review:focus`, and the test job of `.github/workflows/_verify.yml`, which puts it in the job summary.

### `scripts/checks/scripts-doc.mjs`

Build `docs/scripts.md`, the docs page that lists every script, from the comment at the top of each script.

The first paragraph of the comment is the summary, a final `Used by:` paragraph says who runs the script, and the usage line
comes from the script's `usage:` help text. Without `--write` it only checks: it fails when the page is out of date, when a
runnable script has no header comment, or when a script sits outside a known folder. Files in `lib/` and `*.test.mjs` are
not listed.

```bash
node scripts/checks/scripts-doc.mjs [--write] [root]
```

**Used by:** `pnpm docs:scripts` (writes), `pnpm check:scripts-doc` (checks), `pnpm verify` and the pre-commit hook.

### `scripts/checks/serve-static.mjs`

Serve a static build under a base path the way GitHub Pages does.

For local checks before a deploy: links and assets that work on the dev server can still fail under the base path. The port
comes from `PORT` (default 4410).

```bash
node scripts/checks/serve-static.mjs <dir> <base-path>
```

**Used by:** the `serve-pages` target of `apps/docs`.

## Local infrastructure

Local development infrastructure.

### `scripts/infra/mongo-users.mjs`

Creates the two MongoDB users a deployment needs, so only iam-service can read the sign-in database.

The app user may read and write the app database. The IAM user may read and write that and the sign-in database. Running
it again sets the same roles and the passwords given, and takes away any other role. It needs a login that may manage
users. MongoDB Atlas does not allow these commands: see docs/database-users.md.

```bash
node scripts/infra/mongo-users.mjs
```

**Used by:** you, by hand, once per deployment.

### `scripts/infra/worktree-env.mjs`

Give a git worktree its own `.env`, so it can run the app and the e2e tests next to the other worktrees.

Run inside the new worktree. It copies the main checkout's `.env`, adds the app URLs that only `.env.example` names, with the app ports moved up by number x 100, a Mongo
database of its own (`<database>-wt<number>`, which it lets the app's Mongo user write to) and Redis database <number>.
The containers are shared, so `pnpm infra:up` must be running.

```bash
node scripts/infra/worktree-env.mjs <number>
```

**Used by:** you, by hand, after `git worktree add`.

## Release

Version bump and release readiness.

### `scripts/release/build-package.mjs`

Build one workspace package into its `dist-npm/` folder, ready to publish to npm.

The package keeps exporting `./src/*.ts` inside the monorepo. This compiles `src` (without specs) to JavaScript and
declarations, adds the file extensions Node needs to relative imports, and writes a `package.json` with concrete version
ranges in place of `catalog:` and `workspace:*`. Publish from `dist-npm/`.

A package with no TypeScript (config, scripts, the CommonJS Nx plugin) lists its files in `npmCopy` instead:
`[{ from, files }]`, with `from` relative to the package. They are copied as they are, keeping their paths under `from`. A
file with `*` is a glob and one starting with `!` leaves matches out. `npmCatalog` names a JSON file to write the stack's
catalog versions into, and `npmType` sets the
published `type` (default: module).

A compiled package lists folders it ships next to `dist/`, such as schemas, in `npmAssets`.

```bash
node scripts/release/build-package.mjs <package-dir> [--version <x>]
```

**Used by:** the `build` target of each publishable library, and `scripts/release/pack-smoke.mjs`.

### `scripts/release/bump-version.mjs`

Bump one version across the monorepo in lockstep.

Updates every Flutter app's `pubspec.yaml` (`x.y.z+build`, the build number goes up by one) and the root and every workspace
`package.json` (`x.y.z`). The Flutter apps are the source of truth for the current version.

```bash
pnpm bump [major|minor|patch] [--dry-run] [--yes]
```

**Used by:** `pnpm bump`, the first step of a release (see `docs/ci-cd.md`).

### `scripts/release/first-publish.mjs`

Put new package names on npm by hand, once, and give each a trusted publisher.

npm's trusted publishing cannot create a package name, so the first version of a new package is a release candidate that
a person publishes; after `--trust`, the release tag publishes the real version through `release.yml`. A package is new
while npm has no version of it other than release candidates. Without `--publish` or `--trust` nothing changes anywhere.
npm asks for two-factor approval in the terminal; this script never reads or prints a token.

```bash
node scripts/release/first-publish.mjs [--version <rc>] [--publish | --trust]
```

**Used by:** the maintainer, when a release adds packages (see "Releasing" in `docs/ci-cd.md`).

### `scripts/release/pack-smoke.mjs`

Install a built package from tarballs in an empty project, to prove it works outside the monorepo.

It packs the package's `dist-npm/` and that of every workspace package it needs, installs them with their peers in a temp
folder, imports every export with plain `node` and type-checks a strict `nodenext` consumer. A `smoke.mjs` in the package
folder then runs inside that project, to check behaviour. `--with` adds packages the smoke needs beyond the package's own
dependencies. Build the packages first.

```bash
node scripts/release/pack-smoke.mjs <package-dir> [--with <package-dir>...]
```

**Used by:** the `pack-smoke` target of each publishable library.

### `scripts/release/release-check-lib.mjs`

The logic of `release-check.mjs` that needs no Docker or network: the product variants, the clean environment of a new user,
the precondition checks, and the edits that make a generated project's workflows runnable with act.

**Used by:** `release-check.mjs` and `check-identity.mjs`.

### `scripts/release/release-check.mjs`

Check HEAD the way a new user would meet it, then record it so its release tag can be pushed. It clones HEAD into a temporary
folder and there runs the stack's gates, makes every product variant with `check-identity.mjs` (tests first with no `.env`, no
emulator and no infrastructure), and runs a fresh web and app project's own CI with act. It never stops your containers or
servers: free the ports first. It belongs to the stack: init-project removes it.

```bash
node scripts/release/release-check.mjs [--only <regex>] [--min-free-gb <n>] [--keep]
```

**Used by:** you before tagging a release (`pnpm release:check`). The pre-push hook reads its record.

### `scripts/release/release-plan.mjs`

Check that a release tag is ready to publish and say which packages it publishes.

Every publishable package (an Nx project tagged `publish:npm`) and the root `package.json` must carry the tag's version, and
the root `CHANGELOG.md` must have an entry for it. Every publishable package is published, with or without an entry in its own
changelog, so all of them are on npm at one version. `--registry` skips the ones already there. Files are read from the git
tag, not from the working tree.

The pre-push hook also refuses a tag whose tree `release-check.mjs` has not passed.

```bash
node scripts/release/release-plan.mjs <v-tag> [--ref <ref>] [--registry] [--json]  |  node scripts/release/release-plan.mjs <v-tag> --notes  |  node scripts/release/release-plan.mjs --from-push
```

**Used by:** the pre-push hook (`--from-push`) and the Release workflow.

### `scripts/release/release-record.mjs`

The record `release-check.mjs` writes when a commit passes, and the pre-push tag check reads. It is keyed by the tree, not the
commit: the release tag is on a merge commit on main whose tree equals the tested branch commit's.

**Used by:** `release-check.mjs` and `release-plan.mjs --from-push`.

### `scripts/release/wait-for-tarballs.mjs`

Wait until npm serves the tarball of every publishable package of a release tag.

npm accepts a publish before its CDN serves the file, so an install minutes later can get a 404. Asks for each tarball
until it answers 200, and exits 1 with the ones still missing at the timeout.

```bash
node scripts/release/wait-for-tarballs.mjs <v-tag> [--ref <ref>] [--timeout <seconds>]
```

**Used by:** the Release workflow, before it creates the GitHub release.

## Docker

Build and run service images, and keep their dependencies in sync.

### `scripts/docker/build-docker-image.mjs`

Build, and optionally push, a service's Docker image.

Tags the image `latest` and with the package version. Environment variables: `DOCKER_IMAGE_NAME` (the registry image name,
which also enables pushing), `DOCKER_PUSH` (`true` to push), `DOCKER_PLATFORMS` (default `linux/amd64`) and `DOCKER_EXTRA_TAG`
(one more tag, such as a commit SHA).

```bash
node scripts/docker/build-docker-image.mjs <image-name> [--builder <name>]
```

**Used by:** the `docker:build` target of `todo-service`, `iam-service`, `todo-ui` and `todo-mobile`.

### `scripts/docker/run-docker-image.mjs`

Run a service's Docker image locally.

Publishes the service port (`<NAME>_API_PORT` from `.env`, else 3000) and loads the environment variables from `.env`.

```bash
node scripts/docker/run-docker-image.mjs <image-name>
```

**Used by:** the `docker:run` target of `todo-service`, `iam-service` and `todo-ui`.

### `scripts/docker/sync-bundle-dependencies.mjs`

Keep a deployable project's `package.json` dependencies equal to what its build output actually requires.

Reads the external modules the build output requires and writes any that are missing to `package.json`. `--check` exits
non-zero instead of writing; `--skip-build` uses the existing build output instead of running `nx build`.

```bash
pnpm sync:deploy-deps <nx-project-name> [--check] [--skip-build]
```

**Used by:** `pnpm sync:deploy-deps <project>`, and the `sync-deploy-deps` target of the services, which `pnpm verify` runs.

## Websites

Deploy files for prerendered websites.

### `scripts/web/prepare-static-deploy.mjs`

Writes `build/deploy/nginx.conf` for a prerendered website: the security policy is made from the built pages and from the
same VITE_ settings they were built with. Build the app first. Usage: node scripts/web/prepare-static-deploy.mjs <app>

```bash
node scripts/web/prepare-static-deploy.mjs <app>
```

**Used by:** the app's `prepare-deploy` Nx target, which `docker:build` and `e2e` depend on.

## Project setup

For a project made from the stack.

### `scripts/project/init-project.mjs`

Turn a fresh download of the stack into your own project.

The shared packages are installed from npm at the stack's version, under their own names (scripts/project/lib/packages.mjs).
Makes one of two products. The web product is the React app and signs in with Better Auth. The app product is the Flutter app
and its website and signs in with Firebase. The other sign-in method is removed (scripts/project/lib/identity.mjs). A web
product gets its own README, rules and docs from scripts/project/templates/ (`--workspace-name` renames workspaces,
scripts/project/lib/workspace-name.mjs; `--no-sign-in` leaves out sign-in and workspaces, scripts/project/lib/sign-in.mjs).
`--allow-guests` lets people use the app product without signing in (scripts/project/lib/app.mjs). The run is recorded in
gentlemans-stack.config.json. The copy publishes nothing to npm, so it loses the release workflow and tag check
(scripts/project/lib/publishing.mjs). Renames the scope, slug, display name, bundle id and repo URLs, renames the example
apps, installs, formats and runs `git init`. It prompts for anything not given as a flag; `--files-only` only writes the files, the same
ones for the same version and answers. `stack-scripts update` brings the finished project later
releases.

Run it once, right after the download:
`npx tiged ersanyamarya/gentlemans-stack my-app && node my-app/scripts/project/init-project.mjs`

```bash
node scripts/project/init-project.mjs [--slug <s>] [--scope <s>] [--name <n>] [--org-id <id>] [--repo <o/n>] [--product <web|app>] [--allow-guests] [--workspace-name <workspace|team|space>] [--no-sign-in] [--yes]
```

**Used by:** you, once.

### `scripts/project/sync-from-stack.mjs`

Copy the stack's kit paths into a project that follows the stack.

The paths come from the project's `stack-sync.json`, and the npm package scope is rewritten on the way. `--check` exits
non-zero when a kit file was hand-edited or is behind the stack and writes nothing; `--dry-run` lists what would change;
`--force` overwrites files that were edited by hand.

Deprecated from 1.3.0: a product installs the stack's packages from npm with pnpm and copies the rest once. The replacement
table is in the README under "Starting a product". Kept in the stack until the products have moved.

```bash
node scripts/project/sync-from-stack.mjs [--check | --dry-run] [--force] [--stack <dir>]
```

**Used by:** the `stack-sync` job of `.github/workflows/_verify.yml` (with `--check`), and you, in a synced project.

### `scripts/project/sync-skills.mjs`

Copy the stack's agent skills into this project's `.claude/skills`, as `stack-scripts skills`. A lock file records what was
copied, so an update never overwrites a skill file the project edited, and never touches the project's own skills.

A skill is written as `init-project` would have left it: the project's own packages under its scope, and what it does not
have a copy of named as the package or the website page. The Flutter skills go only to a project with a Flutter app.

```bash
node scripts/project/sync-skills.mjs [--check | --dry-run] [--force | --keep-edited]
```

**Used by:** a project after it upgrades the stack's packages.

### `scripts/project/update-from-stack.mjs`

Take later stack changes to the files a project copied from the stack, keeping the project's own edits.

It downloads the release tags of the stack, makes the project again from the old and the new version with the answers recorded
in gentlemans-stack.config.json, and merges the difference (scripts/project/lib/update.mjs). The design system, the email
templates and iam-service are only changed when a person at a terminal chooses each one and confirms twice. It needs a clean
git tree and never commits. For an app product the two versions are made by a full init-project run, which renames the
Flutter app, so it needs Flutter.

```bash
node scripts/project/update-from-stack.mjs [--dry-run] [--to <version>] [--yes] [--source <repo>]
```

**Used by:** you, in a project made by init-project, as `stack-scripts update`.

## Error reporting

Source maps and stacks for browser errors.

### `scripts/observability/decode-stack.mjs`

Turns a minified production stack back into original files and lines.

Reads a stack from a file or standard input and `--maps <dir>`, the folder of one release's source maps. A frame whose
map is not there is printed unchanged. Nothing is fetched.

**Used by:** you, by hand, with a stack copied from Grafana.

### `scripts/observability/keep-source-maps.mjs`

Moves a web build's source maps out of the public folder, so they are never served.

Takes the app folder. Every `.map` under `.output/public` goes to `.source-maps/<release>/`, where the release is
`VITE_RELEASE` or the app's `package.json` version (the same one its error reports carry). It fails when the build made
no maps, or when one is left anywhere under `.output`.

```bash
node scripts/observability/keep-source-maps.mjs <app-dir>
```

**Used by:** the `build` target of a web app.

### `scripts/observability/shoot-dashboards.mjs`

Takes the Grafana dashboard screenshots shown in the docs.

Opens every dashboard in `LOCAL_INFRA/grafana/dashboards/` on the local Grafana and saves it as a WebP file in
`docs/diagrams/`. Start the services and use the app for a few minutes first, or the graphs are empty. The
dashboards that follow one trace show the latest account mail, so sign up once too. The images are public: this checkout's
path is cut from stack traces, and a page that still shows a home folder is not saved.

```bash
node scripts/observability/shoot-dashboards.mjs
```

**Used by:** a person, by hand, after a dashboard changes.

## Flutter

Targets of every generated Flutter app, run through Nx.

### `scripts/flutter/build-bundles.mjs`

Build the release store artifacts of a Flutter app.

Builds an Android App Bundle (`.aab`), an iOS IPA and/or a Mac App Store package (`.pkg`), all obfuscated with split debug
info. The artifacts are copied to `dist/<app>/release` and the symbols go to `dist/<app>/symbols`.

An app with flavors is built as `production`: the services' addresses come from the environment variables `IAM_BASE_URL`,
`TODO_BASE_URL` and `WEB_APP_URL` (or the app's `env/.env`), and `lib/main.production.local.dart` is the entry point when it
exists. The app's own build check fails a local address.

```bash
node scripts/flutter/build-bundles.mjs [app] [--appbundle] [--ipa] [--macos] [--all] [--dry-run]
```

**Used by:** the `bundle` target of every generated Flutter app.

### `scripts/flutter/build-check.mjs`

Debug-build every platform a Flutter app has, to prove it still compiles.

Builds the Android APK, iOS without codesigning, macOS and web, and stops at the first failure.

```bash
node scripts/flutter/build-check.mjs [app] [--dry-run]
```

**Used by:** the `build-check` target of every generated Flutter app.

### `scripts/flutter/build-release.mjs`

Build, install and launch a release build of a Flutter app on every connected device.

Targets every connected Android phone, iPhone and this Mac. A release build runs standalone, so you can unplug afterwards.
macOS is installed to `~/Applications`, replacing any earlier copy. An app with flavors gets its development app this way;
store builds are the `bundle` target.

```bash
node scripts/flutter/build-release.mjs [app]
```

**Used by:** the `build-release` target of every generated Flutter app.

### `scripts/flutter/bundle-fonts.mjs`

Replace the `google_fonts` package with fonts bundled in a Flutter app.

Three commands: `scan` lists the `GoogleFonts` usages and weights as JSON; `fetch` downloads static TTFs from
github.com/google/fonts into `assets/fonts` and prints the pubspec `fonts:` block; `verify` exits 1 while a `google_fonts`
reference or a missing font asset remains. Editing the Dart files and the pubspec is left to the caller. Fonts the design tokens
declare are copied by `design-tokens:generate`, not by this script.

```bash
node scripts/flutter/bundle-fonts.mjs <scan|fetch|verify> [app] [--family <dir> --weights 400,700 --italic]
```

**Used by:** you. It is not an Nx target.

### `scripts/flutter/codegen.mjs`

Regenerate a Flutter app's Dart code once, without a backend.

Runs `swagger_parser` on the checked-in `schemes/` if the app uses it, then `build_runner` if the app has it
(Retrofit, `json_serializable` and similar), then formats the clients. With `--check` it fails when the committed code
differs from what it generates.

```bash
node scripts/flutter/codegen.mjs [app] [--check] [--dry-run]
```

**Used by:** the opt-in `codegen` target (the `--codegen` flag of the `mobile-app` generator) and `codegen-check`.

### `scripts/flutter/e2e-sync.mjs`

Run todo-mobile's sync engine against the real services. Starts its own MongoDB and Redis containers and Auth emulator
on free ports, builds iam-service (Firebase sign-in) and todo-service, runs `test_live/sync_live_test.dart`, sends a
create from another origin in headless Chrome, and stops everything. It reads no `.env` and leaves `pnpm infra:up` and
services you have running alone, but it rewrites both services' `dist` folders: stop a watching `serve` first.
Needs Docker, Java, Flutter and Google Chrome (or `CHROME_BIN`).

```bash
node scripts/flutter/e2e-sync.mjs
```

**Used by:** you, by hand, after a change to the sync engine or the write protocol.

### `scripts/flutter/e2e-web.mjs`

Run a Flutter app's browser test with everything it talks to: builds and starts iam-service and todo-service, starts
chromedriver, runs the app's `e2e-web` target and stops them. MongoDB, Redis and the Auth emulator must be up, and the
repository root needs a `.env`.

  pnpm dlx firebase-tools@16.0.1 emulators:exec … "node scripts/flutter/e2e-web.mjs <app>"

```bash
node scripts/flutter/e2e-web.mjs <app>
```

**Used by:** the `e2e-web` job of `_verify.yml` in a Firebase project, and `check-identity.mjs`.

### `scripts/flutter/filter-app-spec.mjs`

Write an OpenAPI document without the website-only parts.

Drops the operations tagged "Web" and the schemas only they used, so a mobile app does not generate clients for them. The
function `filterAppSpec` is also exported.

```bash
node scripts/flutter/filter-app-spec.mjs <input.json> <output.json>
```

**Used by:** `sync-api-schema.mjs`.

### `scripts/flutter/firebase-setup.mjs`

Connect a Flutter app to your Firebase project: register its platforms, add the Android debug SHA-1 and turn on email and
Google sign-in. Safe to run again: it finds what is already registered.

An app with `development` and `production` flavors takes one project for each: `--environment development` (the default)
registers the `.dev` ids, and `--environment production` writes `lib/main.production.local.dart`,
`lib/firebase_options.production.local.dart` and `Flutter/Firebase.production.xcconfig`.

With `--support-email` it deploys the sign-in providers from a temporary file outside the project, so the address is never
written into it. When the app's `.gitignore` lists `android/app/google-services.json`, the real values go only into
`lib/firebase_options.local.dart`, `lib/main.local.dart` and each `Flutter/Firebase.xcconfig` (the Google URL scheme). It must
list those too, and no other file changes. It lets
`localhost` open sign-in popups when `gcloud` is logged in. It prints the steps that stay manual. Needs `firebase login`, the `flutterfire` CLI and, for Android, `keytool`.

```bash
node scripts/flutter/firebase-setup.mjs [app] --project <id> [--environment <name>] [--support-email <email>] [--dry-run]
```

**Used by:** the `firebase-setup` target of a Flutter app with Firebase sign-in.

### `scripts/flutter/generate-assets.mjs`

Regenerate a Flutter app's launcher icons and native splash screens from its artwork.

Reads `assets/icon/`, `flutter_launcher_icons.yaml` and `flutter_native_splash.yaml`. It overwrites the committed platform
files, so run it when the artwork changes, not on every build. A step whose YAML file is missing is skipped.

```bash
node scripts/flutter/generate-assets.mjs [app] [--dry-run]
```

**Used by:** the `generate-assets` target of every generated Flutter app.

### `scripts/flutter/prepare-web-deploy.mjs`

Build a Flutter app's web release for deployment, and write the nginx headers that go with it.

The services' addresses come from the environment variables `IAM_BASE_URL` and `TODO_BASE_URL` (and `WEB_APP_URL`, optional).
They become `--dart-define`s and the Content-Security-Policy, written to `build/deploy/nginx.conf` for the app's Dockerfile.
An app without sign-in (no `lib/firebase_options.dart`) instead reads the addresses its `lib/core/config/build_config.dart`
lists, and its policy allows nothing from Google.
With `lib/main.local.dart` (written by `firebase-setup`) the build uses your Firebase project, otherwise the demo one.

In an app with flavors the build is for production unless `APP_ENV=development`: it uses `lib/main.production.local.dart`,
refuses the development entry point alone, and runs the app's `tool/check_build_config.dart`, which fails a local address.

```bash
node scripts/flutter/prepare-web-deploy.mjs [app] [--dry-run]
```

**Used by:** the `docker:build` target of a Flutter app with a Dockerfile.

### `scripts/flutter/rename-app.mjs`

Set a Flutter app's display name on every platform folder it has.

Uses the `rename` package (`setAppName`), which it activates globally first.

```bash
node scripts/flutter/rename-app.mjs [app] --name "<name>" [--dry-run]
```

**Used by:** the `rename-app` target of every generated Flutter app.

### `scripts/flutter/run-all.mjs`

Build, install and launch a debug build of a Flutter app on every connected device.

Android goes through `adb`, iOS keeps `flutter run` alive in the background, and macOS opens the debug `.app`.

```bash
node scripts/flutter/run-all.mjs [app]
```

**Used by:** the `run-all` target of every generated Flutter app.

### `scripts/flutter/sync-api-schema.mjs`

Fetch the backend OpenAPI documents a Flutter app reads and write them into the app.

Drops the website-only operations (tag "Web") and writes `schemes/<name>.json`. The names come from the app's
`swagger_parser.yaml`; without one it writes `schemes/openapi.json`. If the app uses `swagger_parser`, it also regenerates the
Dart clients. The backends must be running.

```bash
node scripts/flutter/sync-api-schema.mjs [app] [--url <name>=<url>]...
```

**Used by:** the opt-in `sync-api` target (the `--syncApi` flag of the `mobile-app` generator).

## Agent hooks

Hooks that coding agents run.

### `scripts/agent-hooks/flutter-stop.mjs`

Claude Code Stop hook that tidies the Flutter code an agent just changed.

Finds the Flutter apps under `apps/` with uncommitted `.dart` changes, runs `dart format` and `dart fix` on the changed files
only, then `flutter analyze` for that app. It never blocks the agent: problems are printed to stderr.

```bash
node scripts/agent-hooks/flutter-stop.mjs
```

**Used by:** the Stop hook in `.claude/settings.json`.
