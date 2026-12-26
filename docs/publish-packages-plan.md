# Publish the stack as packages and release 1.3.0

A product installs everything it takes from the stack with pnpm, so it no longer needs `sync-from-stack`. That covers the server
libraries, connectors, Cloud Run scripts, Nx generators, shared scripts and lint config. The same release opens the "unauthorized"
causes, adds a Firebase Auth emulator sign-in mode and makes the `server-setup` favicon configurable. When every phase is done, 1.3.0
is on npm with a GitHub release page, and this repo still runs its own packages from source.

## How to use this plan

- Work through the phases in order, one coordinator session per phase. Tick a task's box (`[ ]` to `[x]`) when its check passes.
- Branching: one branch for the whole plan, `feat/publish-packages`, and one pull request into `main`. The branch and the PR
  are both created only when the user says yes.
- **USER YES** in a task means: stop, show exactly what will run, and wait for an explicit yes in that session. Every commit,
  push, tag and publish needs its own yes, also where a row does not repeat it.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - the emulator provider in Phase 4: it accepts unsigned tokens, so a gap in its guards lets anyone sign in as anyone, and a
    normal test run would not show it.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). Its rows run inline.
- **`claude-agent/haiku` and `claude-agent/opus` rows run as subagents** through OpenCode's `subagent` tool with that string as
  `model`. The brief must stand alone: task row, files, "Done when" check and, for `claude-agent/opus`, its reason. The
  coordinator reviews the diff, runs `pnpm nx test <project>` or `pnpm test:scripts`, then ticks the box.
- **Batch:** consecutive `claude-agent/haiku` rows on nearby files go to one subagent; a lone one-file row runs inline.
  Subagents on the same files run one after another.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

**The packages**

The user's list is 22 packages. The shared lint config and the shared scripts add two, so 24 names are new on npm. `brand-assets`
is already published, which makes 25 publishable packages.

| Group | Package | Folder | Internal dependencies |
|---|---|---|---|
| Server | `app-error-model` | `models/app-error-model` | none |
| Server | `app-errors` | `libs/app-errors` | `app-error-model` |
| Server | `auth` | `libs/auth` | `app-errors` |
| Server | `auth-firebase` | `platforms/gcp/auth-firebase` | `app-errors`, `auth` |
| Server | `cache` | `libs/cache` | none |
| Server | `contract-kit` | `libs/contract-kit` | `app-error-model` |
| Server | `rate-limit` | `libs/rate-limit` | none |
| Server | `request-logger` | `libs/request-logger` | none |
| Server | `server-setup` | `libs/server-setup` | `app-errors`, `auth`, `cache`, `contract-kit`, `rate-limit`, `request-logger` |
| Libraries | `auth-iam` | `libs/auth-iam` | `app-errors`, `auth` |
| Libraries | `configuration`, `email`, `idempotency`, `observability`, `test-support` | `libs/<name>` | none |
| Connectors | `connector-factory` | `connectors/connector-factory` | none |
| Connectors | `mongodb-connector` | `connectors/mongodb-connector` | `connector-factory`, `rate-limit` |
| Connectors | `queue-connector`, `redis-connector`, `smtp-email-connector` | `connectors/<name>` | `connector-factory` |
| Tools | `cloud-run` | `platforms/gcp/cloud-run` | none; today four shell scripts and a JSON file with no `package.json` |
| Tools | `nx-plugin` | `tools/nx-plugin` | none at run time; its output uses the packages above |
| Tools, new | `biome-config` | `tools/biome-config` | none |
| Tools, new | `scripts` | `tools/stack-scripts` | none |

Runtime imports are closed: nothing here imports a workspace package outside the table. The output of `nx-plugin` is not closed; see
"Generators outside the stack".

**Build output**

- Source manifests keep exporting `./src/*.ts`. Published files go only to `<package>/dist-npm/`, as `tools/brand-assets` does,
  with a generated `package.json`. `nx.json` already sets `packageRoot` to `dist-npm` for `nx-release-publish`.
- Compile with `tsc` in bundler mode, then add the extensions Node needs to relative imports in the `.js` and `.d.ts` files. Trials on
  2026-12-26 did this for all 20 TypeScript packages without source edits, and every export loaded in plain Node ESM. A strict
  `nodenext` consumer with `skipLibCheck: false` type-checked, except that `email` needs `@types/react`. The trials linked the
  dependencies; they did not install tarballs.
- The overrides on `tsconfig.base.json` that worked: `module: esnext`, `moduleResolution: bundler`, `declaration: true`,
  `emitDeclarationOnly: false`, `composite: false`, `declarationMap: false`, `importHelpers: false`, `rootDir` at the repo root.
  Use `types: ["node"]` only where the package has `@types/node`. `observability` also needs the DOM libs.
- The JavaScript must be ESM with `"type": "module"`. Many source manifests lack that field, so a plain `nodenext` build of them
  would emit CommonJS.

**Dependencies in the published manifest**

| Kind | Packages | Why |
|---|---|---|
| Peer | `hono`, `@hono/node-server`, `@orpc/server`, `@orpc/openapi`, `@orpc/zod`, `@orpc/otel`, `zod`, `evlog`, `@opentelemetry/api` | The product uses the same instance, and the oRPC packages must resolve to one version |
| Peer | `mongoose`, `bullmq`, `react`, `vitest`, `@nx/devkit`, `@nx/js`, `@nx/node`, `@biomejs/biome` | The product owns the version |
| Peer | `ioredis` | Required by `redis-connector` and `queue-connector`; optional in `cache`, `rate-limit` and `idempotency`, which only use its types |
| Optional peer | `firebase-admin`, `@types/react` | `auth-firebase/jwks` does not need `firebase-admin`; only TypeScript users of `email` need the types |
| Peer | `@gentlemans-stack/app-errors` | `isAppError` uses `instanceof`, so a second copy would turn known errors into 500s |
| Dependency | the other internal packages (`^<version>`) and all other runtime dependencies | Installed for the product |

A package lists only what its own source manifest depends on. The split lives in the build script, so the source manifests and the
Docker dependency sync do not change.

**Generators outside the stack**

| Generator | What breaks in a project that only installs the plugin |
|---|---|
| All | The `@gentlemans-stack` scope is hardcoded for new packages, `workspace:*` is written for stack packages, `catalog:` names entries the project may not have, and `tsconfig` references point at `../../libs/*` |
| `connector`, `contract`, `domain`, `model`, `mcp-server` | Only the points above; `domain` also uses `test-support` |
| `deployable-service` | Calls `scripts/docker/*.mjs` and `platforms/gcp/cloud-run/*.sh` by path. `--platform=gcp` silently leaves out Firebase auth, because it looks for the package's folder |
| `deployable-web-app` | Works with `--designSystem=none` once `scripts/docker` and `scripts/observability` are commands. `--createDesignSystem` runs `ui-libs/design-tokens/scripts/generate.mjs` |
| `docs-site` | Works without a design system. Copies `serve-static`, `check-built-links` and their helpers from the stack |
| `mobile-app`, `mobile-app-rename` | Need `ui-libs/design-tokens` (tokens, fonts and its generate script) and `scripts/flutter/*.mjs`. The default org ID is `com.gentlemansstack` |

No generator needs `design-system` itself. The token generator is the one gap; it goes into `@gentlemans-stack/scripts` (Phase 7).

**What the products sync today, and what replaces it**

| Synced path or replacement | Replacement in 1.3.0 |
|---|---|
| `libs`, `connectors`, `platforms/gcp`, `tools/nx-plugin` | The packages above |
| `scripts/flutter`, `scripts/agent-hooks`, `scripts/lib/help.mjs`, the Docker, bump and dependency-sync scripts | Commands in `@gentlemans-stack/scripts` |
| `biome.shared.jsonc` | `@gentlemans-stack/biome-config` |
| `.claude/skills/*`, `.editorconfig`, `analysis_options.yaml` | Copied once by a new `project-files` generator |
| `tools/image-gen-tools` | `@gentlemans-stack/brand-assets`, already published |
| Replace `@gentlemans-stack/` with the product's scope | Not needed: imports keep `@gentlemans-stack/`, and generators read the product's scope |
| Replace `DEFAULT_APP` and `gentlemans-stack-multiarch` | `defaultApp` and `dockerBuilder` in `gentlemans-stack.config.json` |
| Replace `com.gentlemansstack` | `orgId` in the same file, or `--orgId`; no stack default outside the stack |
| Replace `x-gentlemans-stack-response` | Nothing: it is an internal OpenAPI marker in `contract-kit`, the same for everyone |
| Exclude `brand-favicon.g.ts` | The `favicon` option of `server-setup` |

Both products' sync files already name paths the stack has moved or removed, such as `scripts/build-docker-image.mjs`,
`tools/image-gen-tools` and the `flutter-sync-engine` skill.

**Release facts**

- All 24 new names returned 404 from npm on 2026-12-26; `brand-assets` is at 1.2.0.
- npm trusted publishing cannot do the first publish of a new name: `npm trust` requires a package that already exists, npm 11.15 or
  newer and two-factor authentication ([npm trust](https://docs.npmjs.com/cli/v12/commands/npm-trust/)). After one two-factor prompt,
  npm offers to skip it for 5 minutes, and with 2 seconds between calls that covers about 80 packages.
- A new trusted publisher expires unless its first successful publish happens within 2 days
  ([trusted publishers](https://docs.npmjs.com/trusted-publishers)). npm checks the settings only at publish time.
- So the user publishes `1.3.0-rc.0` by hand, adds the trusted publishers, and the `v1.3.0` tag then publishes 1.3.0 through
  `release.yml`.
- npm's `repository.url` must match the GitHub repository exactly.
- `scripts/release/release-plan.mjs` finds packages by a `project.json` with the `publish:npm` tag. Most of these packages keep their
  Nx name in `package.json` instead.
- `pnpm bump` reads only single-level globs such as `libs/*`, so it misses `platforms/*/*`. `auth-firebase` is still at 0.0.1, and
  the release check would reject the tag.

**Working rules**

- Follow `AGENTS.md`: factory functions, sorted keys, tabs, no new dependency without a need, tests that fail when the code
  breaks. Load the `script-writer`, `app-errors` and `library-adapter-tests` skills for the tasks they match.
- Explore with `trail ask` and `trail callers` first. Look up library APIs in Context7 before using them.
- Never read `.env` or key files, here or in the products. Never print npm credentials. Do not change files in the products.
- Put tarballs and test projects in a fresh temp folder, never in the repo.

## Phase 0: One package builds and installs

**Value:** `app-error-model` can be installed from a tarball and used in plain Node, through a build the other packages reuse.
**Done when:** `pnpm nx run app-error-model:build` writes `dist-npm/`, `pnpm nx run app-error-model:pack-smoke` passes, and
`pnpm test:scripts` and `pnpm verify` pass.

| Done | Task | Model |
|---|---|---|
| [x] | Add `scripts/release/build-package.mjs <package-dir>`: compile `src` without specs into `dist-npm/dist` with the overrides in Ground rules, using a temp tsconfig that is always removed. Add `.js` or `/index.js` to extensionless relative imports in `.js` and `.d.ts` files, checked against the emitted files; fail on one that resolves to nothing. | claude-agent/sonnet |
| [x] | In the same script, generate `dist-npm/package.json`. Turn each source `exports` entry, including `./*`, into `types` and `default` paths under `./dist`. Resolve `catalog:` from `pnpm-workspace.yaml` and `workspace:*` to `^<version>`. Split peers as in Ground rules. Add `description`, `engines`, `files`, `license`, `homepage`, `bugs`, `repository` with `directory`, `publishConfig.access` and `type`. Copy README, CHANGELOG and LICENSE. | claude-agent/sonnet |
| [x] | Add a `--version <x>` option that sets the version of the package and of its internal ranges in `dist-npm` only, for the `1.3.0-rc.0` publish. | claude-agent/haiku |
| [x] | Add `scripts/release/build-package.test.mjs` on a small fixture package: folder and file imports, a wildcard export, `catalog:`, `workspace:*`, a peer, an optional peer, `--version`, and the failure on an unresolved import. | claude-agent/sonnet |
| [x] | Add `scripts/release/pack-smoke.mjs <package-dir>`: `pnpm pack` the built package and its internal dependencies, `npm install` the tarballs and peers in a temp project, import every export with plain `node`, type-check a strict `nodenext` consumer with `skipLibCheck: false`, and fail if any manifest still has `workspace:` or `catalog:`. | claude-agent/sonnet |
| [x] | Give `models/app-error-model` a `project.json` (name, `type` tag as sibling packages use, `publish:npm`), with `build` (output `dist-npm`, inputs that include the build script and `pnpm-workspace.yaml`) and `pack-smoke` (depends on `build` and `^build`) targets. Set `private: false`, add a `CHANGELOG.md`, and remove the `nx.name` it replaces. Check that `pnpm nx show project app-error-model` still lists `test` and `typecheck`. | claude-agent/sonnet |
| [x] | Write header comments for the new scripts, run `pnpm docs:scripts`, and add the scripts to `.fallowrc.json` only if fallow reports them as unused. | claude-agent/haiku |

## Phase 1: The server packages install

**Value:** A product can install `server-setup` and the other eight server packages from tarballs, set its own favicon, and start a
server with plain Node.
**Done when:** `build` and `pack-smoke` pass for the nine server packages, the server smoke answers over HTTP, and `pnpm verify` and
`pnpm nx run-many -t test` pass with no change to how apps import them.

| Done | Task | Model |
|---|---|---|
| [x] | Repeat the `app-error-model` setup for `app-errors`, `auth`, `cache`, `contract-kit`, `rate-limit` and `request-logger`: `project.json`, `private: false`, `CHANGELOG.md`. | claude-agent/haiku |
| [x] | Do the same for `server-setup` and `auth-firebase`. Check each generated manifest against the dependency table, including the optional peers and the `./admin` and `./jwks` subpaths. | claude-agent/sonnet |
| [x] | Add an optional `favicon` (a URL or data URI) to `ServiceServerOptions` in `libs/server-setup/src/lib/service-server.ts`, used by the `/docs` page and escaped for the HTML attribute. The default stays `brandFavicon`. Test the default, a custom value and a value with a quote in it. | claude-agent/sonnet |
| [x] | Extend the `server-setup` smoke: from installed tarballs, create a service server with a one-procedure router, a custom favicon and the memory cache and rate limiter, listen on a free port, and check the health route, `/docs`, `/openapi.json` and one call. | claude-agent/sonnet |
| [x] | Add a smoke for `auth-firebase`: `./jwks` loads in a project without `firebase-admin`, and `./admin` loads with it. | claude-agent/haiku |
| [x] | Update the nine READMEs for npm readers: install command with peers, one runnable example, the `API` section, and full GitHub URLs in place of repo-relative links. Say that the stack packages are upgraded together. | claude-agent/haiku |
| [x] | Check what the new `build` targets do elsewhere: `@nx/esbuild` builds depend on `^build`, and `pnpm verify` builds everything. Compare service bundles and `pnpm verify` time before and after, and log both. | claude-agent/sonnet |

## Phase 2: The other libraries and the connectors install

**Value:** A product can replace its whole synced `libs` and `connectors` folders with installed packages.
**Done when:** `build` and `pack-smoke` pass for all 20 TypeScript packages, and one temp service uses the MongoDB, Redis and queue
connectors with `observability` from tarballs.

| Done | Task | Model |
|---|---|---|
| [x] | Repeat the package setup for `auth-iam`, `configuration`, `email`, `idempotency` and `test-support`. For `email`, add `@types/react` as an optional peer and install it in the type check. | claude-agent/haiku |
| [x] | Repeat it for `connector-factory`, `mongodb-connector`, `queue-connector`, `redis-connector` and `smtp-email-connector`. Check that `ioredis` is a required peer where it is a runtime import, and that declarations using `nodemailer` types resolve for a consumer. | claude-agent/haiku |
| [x] | Repeat it for `observability`, with DOM types for `./web` and `./web-errors`. Keep `@orpc/otel` on the exact version the catalog pins, and prove in the smoke that a server span is recorded, since a second `@orpc/shared` copy would lose it silently. | claude-agent/sonnet |
| [x] | Smoke a CommonJS service bundle, as the stack's services build, that uses these packages both bundled and as externals, with `instrument.js` loaded through `--require`. Cover `getPackageJsonContent` finding the product's `package.json`, not the package's own. | claude-agent/sonnet |
| [x] | Update the eleven READMEs in the same way as in Phase 1. | claude-agent/haiku |

## Phase 3: Products add their own unauthorized causes

**Value:** A product can throw `USER_UNAUTHORIZED` with its own cause, such as `plan_limit`, without changing the stack's model.
**Done when:** A test sends a custom cause through the contract and gets it back, the stack's four causes are still exported as an
enum, the mobile client is regenerated and passes `flutter analyze`, and `pnpm typecheck` passes.

| Done | Task | Model |
|---|---|---|
| [x] | In `models/app-error-model/src/app-error-model.ts`, make `unauthorizedErrorMetadataSchema.cause` a `z.string()`. Keep `unauthorizedReasonSchema` as the documented enum, with a comment like the one on `CONFLICT_CAUSES`. Extend the spec: a product cause and every stack cause parse, and a non-string fails. | claude-agent/haiku |
| [x] | In `libs/contract-kit/src/errors.ts`, drop `UnauthorizedReason` from `appErrorOpenApiCommonSchemas`, as `ResourceConflictReason` is not there either; update `errors.spec.ts`. Test that a custom cause survives `libs/app-errors` error handling and the generated OpenAPI document has no dangling `$ref`. | claude-agent/sonnet |
| [x] | Check every reader of the cause with `trail grep`. Known ones are `workspace-error.ts` and `invite.$token.tsx` in `apps/todo-ui`, which compare strings and need a default branch. No exhaustive switch was found. | claude-agent/haiku |
| [x] | Regenerate `apps/todo-mobile/schemes/*.json` and the Dart clients with `scripts/flutter/sync-api-schema.mjs`. The schemes are already stale (no `email_unverified`), so review unrelated changes separately. The committed Dart client has no `UnauthorizedReason` type today; where a product's client has one, the enum becomes a `String`. | claude-agent/sonnet |
| [x] | Update the text that says a project's `UnauthorizedReason` must list the stack's causes: root `README.md`, `libs/auth/README.md`, `libs/auth-iam/README.md`, `docs/errors.md` and the `app-errors` skill. Note the client type change in the `app-error-model` and `contract-kit` changelogs. | claude-agent/haiku |

## Phase 4: Firebase Auth emulator sign-in

**Value:** A product can test Firebase sign-in locally with its real project ID and without `firebase-admin`.
**Done when:** `pnpm nx test auth-firebase` covers every refusal below, a token from the emulator is accepted, and the provider cannot
be created unless `NODE_ENV` is `development` or `test` and `FIREBASE_AUTH_EMULATOR_HOST` is set.

| Done | Task | Model |
|---|---|---|
| [x] | Add `createFirebaseEmulatorAuthProvider({ projectId })` in `platforms/gcp/auth-firebase/src/firebase-emulator-auth-provider.ts`, exported only as `./emulator`. Port the checks from squadcred's `services/squadcred-service/src/lib/auth.ts` (read-only): `alg` is `none`, `iss` and `aud` match, `exp` is in the future, `sub` is not empty. Creating it throws unless both environment conditions hold; an unset `NODE_ENV` and an empty host are refused. Any project ID is allowed. No option turns a guard off. | claude-agent/opus |
| [x] | Add specs: each `NODE_ENV` value and unset, with the host set, unset and empty; a real-looking project ID; a signed token; and wrong `iss`, wrong `aud`, expired, missing `exp`, missing `sub` and malformed tokens. Run `pnpm check:mutations` on the changed lines. | claude-agent/sonnet |
| [x] | Move `jose` from `devDependencies` to `dependencies` in `auth-firebase`, add `./emulator` to `exports`, and extend the smoke: `./emulator` loads without `firebase-admin`, and creating the provider throws with `NODE_ENV=production` even when the host is set. | claude-agent/haiku |
| [x] | Add a spec that signs in against the running emulator, skipped unless `FIREBASE_AUTH_EMULATOR_HOST` is set, following `services/iam-service/__tests__/firebase-app.spec.ts`. | claude-agent/sonnet |
| [x] | Document `./emulator` in the package README, `docs/identity.md` and `docs/platforms.md`: both variables it needs, that it accepts unsigned tokens for a real project ID, and that a deployed service must never run with these settings. `iam-service` keeps its own emulator setup. | claude-agent/haiku |

## Phase 5: Lint config, scripts and Cloud Run become packages

**Value:** A product can lint, build Docker images, run the Flutter scripts and deploy to Cloud Run without copied files.
**Done when:** In a temp project outside the repo, installed from tarballs, Biome uses the shared config, `stack-scripts --help` lists
every command, `stack-scripts docker-build` and a Flutter command find that project's files, and the Cloud Run deploy dry run works.
The stack's own commands still pass.

| Done | Task | Model |
|---|---|---|
| [x] | Add `tools/biome-config`: move `biome.shared.jsonc` there, export it as `@gentlemans-stack/biome-config`, and extend it from the stack's `biome.jsonc`. Biome loads installed package specifiers in `extends` ([configuration](https://biomejs.dev/reference/configuration)). Keep the ultracite presets in each project's own `biome.jsonc`, since Biome does not follow an `extends` inside this file. Compare `pnpm check` output before and after. | claude-agent/sonnet |
| [x] | Add one helper for the scripts that finds the project root by walking up from the working directory to `pnpm-workspace.yaml`, and reads the optional `gentlemans-stack.config.json` with `defaultApp`, `dockerBuilder` and `orgId`. Reject unknown keys. A script that needs a missing value names the key and the flag. Add this file to the stack with today's values, and add tests. | claude-agent/sonnet |
| [x] | Use the helper in `scripts/flutter`, `scripts/docker`, `scripts/agent-hooks` and `scripts/release/bump-version.mjs`, replacing `import.meta.url` roots, `DEFAULT_APP` and the builder name. Replace todo names in help text. | claude-agent/sonnet |
| [x] | Add `tools/stack-scripts` (`@gentlemans-stack/scripts`) with one bin, `stack-scripts <command>`. Its build copies the listed files from `scripts/`, so the stack's own paths and `docs/scripts.md` stay as they are. Commands: the Docker scripts, `bump`, the Flutter scripts, the Flutter stop hook, and those the generators call (`serve-static`, `check-built-links`, `docs-lint`, `keep-source-maps`, `decode-stack`). Fail the build if a copied file imports one that is not copied. | claude-agent/sonnet |
| [x] | Check `docs-lint` in a project that is not the stack. Ship it only if its rules hold there; otherwise leave it out and drop it from what `docs-site` generates. Log which. | claude-agent/sonnet |
| [x] | Give `platforms/gcp/cloud-run` a `package.json`, remove its exclusion from `pnpm-workspace.yaml` and from fallow, and add bins for the deploy and cleanup scripts. Resolve symlinks before finding `lib.sh`, because npm links bins, and default `REPO_ROOT` to the calling project. Check with `--dry-run` through both npm and pnpm installs; run nothing against Google Cloud. | claude-agent/sonnet |
| [x] | Add tests and smokes for the three packages, plus READMEs, changelogs, `project.json` files and `docs:scripts` output. | claude-agent/haiku |

## Phase 6: Backend generators work outside the stack

**Value:** An empty Nx workspace can install the plugin and generate a model, contract, domain, connector, MCP server and running service.
**Done when:** `pnpm nx run nx-plugin:outside-smoke` does that with packed tarballs and a project scope of `@acme`, then installs,
type-checks, tests and builds everything. The same generators inside the stack still give the same output as before.

| Done | Task | Model |
|---|---|---|
| [x] | Add the outside test first: `outside-smoke` makes a temp pnpm and Nx workspace (`package.json`, `pnpm-workspace.yaml`, `nx.json`, both root tsconfig files), points every `@gentlemans-stack/*` name at its tarball with pnpm `overrides`, runs a generator list, and fails if generated files contain `workspace:*` for a stack package, `../../libs/`, `todo-` or an `@gentlemans-stack` name for a new package. | claude-agent/sonnet |
| [x] | Make `tools/nx-plugin` publishable: `project.json`, a build that copies the JavaScript, schemas, templates and `generators.json` without specs, `@nx/*` peers, and a list of dependency versions generated from the stack's catalog at build time. Check that no template is lost by npm's file filters. | claude-agent/sonnet |
| [x] | Add shared helpers in `generators/shared/generator-utils.js`: the project scope (from `gentlemans-stack.config.json`, else the root `package.json` name, else a clear error); and a stack dependency, which is `workspace:*` with a `tsconfig` reference when that package is in the workspace, and otherwise a version matching the plugin with no reference. | claude-agent/sonnet |
| [x] | Add a helper for third-party versions: keep `catalog:` and add missing entries to the project's `pnpm-workspace.yaml` without changing existing entries or comments. Test an empty file, an existing catalog and an entry with another version. | claude-agent/sonnet |
| [x] | Use the helpers in `model`, `contract`, `domain`, `connector` and `mcp-server`, including their README text and vitest settings. Create a missing root file they need, or fail with its name. | claude-agent/sonnet |
| [x] | Use them in `deployable-service`. Replace script paths with `stack-scripts` and the Cloud Run bin when those folders are not in the workspace. Add Firebase auth for `--platform=gcp` from npm instead of dropping it. Default the MongoDB name to the project's name. | claude-agent/sonnet |
| [x] | Extend `outside-smoke`: start the generated service with no cloud, check its health route, and build its Docker image where Docker is available. Cover `--auth`, `--observability` and `--platform` choices. | claude-agent/sonnet |

## Phase 7: App generators and project files work outside the stack

**Value:** A product can generate web apps and docs sites, and get the shared skills and editor settings, from the installed plugin.
**Done when:** `outside-smoke` also generates, type-checks and builds a web app and a docs site with no design system, `project-files` runs
twice without overwriting an edited file, and `mobile-app` either works or stops before writing anything.

| Done | Task | Model |
|---|---|---|
| [x] | Rework `deployable-web-app` with the shared helpers and `stack-scripts`. Keep existing design systems in the project working. `--createDesignSystem` stops with a clear message before writing when the token generator is missing. | claude-agent/sonnet |
| [x] | Rework `docs-site` in the same way: use `stack-scripts` commands instead of copying the checking scripts. | claude-agent/sonnet |
| [x] | Rework `mobile-app` and `mobile-app-rename`: use `stack-scripts` for Flutter commands, take `orgId` from the flag or config, and remove the todo and stack text. Without a token generator, stop before writing or calling `flutter create`. Both products have their own `ui-libs/design-tokens`, so test a workspace with one too. | claude-agent/sonnet |
| [x] | Add the token generator to `stack-scripts`, let `mobile-app` and `--createDesignSystem` write a starter `tokens.json` and its fonts into the project, and add both to `outside-smoke`. | claude-agent/sonnet |
| [x] | Add a `project-files` generator. It writes `.editorconfig`, `analysis_options.yaml` for each Flutter app, `biome.jsonc` extending the shared package, `gentlemans-stack.config.json` and the chosen skills, once. It never overwrites a file that differs; it lists it instead. | claude-agent/sonnet |
| [x] | Bundle the skills products use today: `add-flutter-page`, `api-endpoints`, `app-errors`, `domain-repository-tests`, `email-templates`, `library-adapter-tests`, `script-writer` and `service-handler-tests`. Remove paths and examples that exist only in the stack, keep the stack's own skill checks passing, and ask before any `pnpm eval:skills` run. | claude-agent/sonnet |
| [x] | Update the plugin README and `docs/generators.md`: install, config file, what each generator needs outside the stack. | claude-agent/haiku |

## Phase 8: Release tooling handles 25 packages

**Value:** A release that would leave an uninstallable package on npm is stopped before the tag, and first publishes are scripted.
**Done when:** `pnpm test:scripts` passes with the new cases, `pnpm bump minor --dry-run` lists every publishable package, and
`node scripts/release/first-publish.mjs` prints the 24 packages in dependency order without publishing.

| Done | Task | Model |
|---|---|---|
| [x] | Make `scripts/release/bump-version.mjs` read two-level globs such as `platforms/*/*` and honour `!` exclusions. Add a test. Set the new and lagging packages to 1.2.0 so they move with the rest. | claude-agent/sonnet |
| [x] | In `scripts/release/release-plan.mjs`, report a problem when a selected package depends on a publishable package that has no changelog entry for the version, unless `--registry` finds that version on npm. Treat the versions `nx-plugin` writes as such dependencies. Add tests. | claude-agent/sonnet |
| [x] | Add `scripts/release/first-publish.mjs --version <rc>`. By default it only prints the plan. `--publish` checks `npm whoami`, builds with that version, and publishes in dependency order with `--access public --tag next`. It leaves the terminal free for npm's prompts, skips what is already on npm, and stops at the first failure so it can be run again. It never reads or prints a token. | claude-agent/sonnet |
| [x] | Add `--trust` to the same script: for each new package, run `npm trust github <name> --repo ersanyamarya/gentlemans-stack --file release.yml --allow-publish --yes`, wait 2 seconds, and skip a package that already has this publisher. Finish with `npm trust list` for each and the time by which the tag must be pushed. Test the plan, the order, skipping and resuming with a fake `npm`. | claude-agent/sonnet |
| [x] | Run `pack-smoke` and `outside-smoke` in `release.yml` before the publish step, and in pull requests when a publishable package is affected. Check that 25 packages fit the job's 30-minute limit, and raise it if not. Run `actionlint`. | claude-agent/sonnet |
| [x] | Make `init-project.mjs` remove the `publish:npm` tag, the publish targets and the package changelogs from the copies it makes, and restore `private: true`. Check both `--identity` choices, since Better Auth projects drop `auth-firebase`. Extend the tests. | claude-agent/sonnet |
| [x] | Mark `sync-from-stack.mjs` as deprecated in its help text and docs, with the replacement table from Ground rules. Keep it in the stack until the products have moved. | claude-agent/haiku |
| [x] | Update `docs/ci-cd.md` "Releasing", `docs/overview.md`, `docs/layers.md`, `docs/platforms.md`, `docs/stack-tooling.md`, the root `README.md` and `AGENTS.md`. Narrow the "Publish the libs" item in `docs/backlog.md` to what is left. Update `dist-npm` handling in `pnpm clean`. | claude-agent/haiku |

## Phase 9: Prepare 1.3.0

**Value:** One reviewed pull request contains everything the 1.3.0 tag needs.
**Done when:** `node scripts/release/release-plan.mjs v1.3.0 --ref HEAD` lists the 24 new packages with no problems, a rehearsal passes,
and the pull request is green.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm bump minor --dry-run`, check that every version becomes 1.3.0, then run it with `--yes`. | claude-agent/haiku |
| [x] | With the `release-prep` skill, turn "Unreleased" in the root `CHANGELOG.md` into the 1.3.0 entry, checked against all commits since `v1.2.0` (69 on 2026-12-26). Write a 1.3.0 entry for each of the 24. `brand-assets` had only test changes at planning time, so it gets no entry unless that changed. The user confirms the text. | claude-agent/sonnet |
| [x] | Run `pnpm verify`, all tests, `pnpm test:scripts`, `pnpm check:mutations`, every `pack-smoke`, `outside-smoke`, `node scripts/checks/docs-lint.mjs` and `trail check`. Run `npm publish --dry-run` in each `dist-npm` and review the file lists. | claude-agent/sonnet |
| [x] | **USER YES:** commit, push the branch and open the pull request with the template and `pnpm review:focus` output. | claude-agent/sonnet |
| [x] | **USER YES:** run the Release workflow by hand on the branch with tag `v1.3.0`. It plans, builds and does a dry run, and publishes nothing. | claude-agent/sonnet |

## Phase 10: Publish

**Value:** A product can install every stack package at 1.3.0 from npm.
**Done when:** npm shows 1.3.0 with provenance for all 24, the GitHub release exists, and `outside-smoke` and the server smoke pass
against the registry instead of tarballs.

A published version can never be replaced. The npm steps need the user's account and two-factor code, so the user runs them.

| Done | Task | Model |
|---|---|---|
| [x] | Build all 24 as `1.3.0-rc.0`, run the smokes on that build, and show the user the plan from `first-publish.mjs`. | claude-agent/sonnet |
| [x] | **USER YES, user runs it:** `node scripts/release/first-publish.mjs --version 1.3.0-rc.0 --publish`. npm asks for two-factor approval on an interactive publish, so expect prompts. If it stops, run it again; it continues with what is missing. | claude-agent/sonnet |
| [x] | Run the smokes in a fresh project installed from the registry at `1.3.0-rc.0`. Fix problems on the branch; a new attempt needs `rc.1` and another yes. | claude-agent/sonnet |
| [ ] | **USER YES:** merge the pull request once its checks pass and the rc works. Do this before the next row, so the 2 days are not spent waiting for review. | claude-agent/sonnet |
| [ ] | **USER YES, user runs it, on the day of the tag:** `node scripts/release/first-publish.mjs --trust`, choosing npm's option to skip two-factor prompts for 5 minutes. Check that all 24 are listed. | claude-agent/sonnet |
| [ ] | **USER YES, same day, at most 2 days later:** on an up-to-date `main`, run the release plan for `v1.3.0`, then `git tag v1.3.0` and `git push origin v1.3.0`. Watch `release.yml`. If some packages fail, fix their trusted publisher and re-run the job; it skips versions already on npm. An expired publisher must be deleted and added again. | claude-agent/sonnet |
| [ ] | Check `npm view` for version, `latest` tag and provenance on all 24, the GitHub release page, and the registry smokes at 1.3.0. Then offer to deprecate the rc versions; that also needs a yes. | claude-agent/sonnet |
| [ ] | Save the packaging, generator and first-publish decisions with `trail note`, then propose deleting this plan file, since the docs hold the lasting steps. | claude-agent/haiku |

## Out of scope

- Moving squadcred or mqtizer5 onto the packages, and deleting the sync in them. That is done later.
- Deleting `sync-from-stack.mjs` from the stack before both products have moved.
- A `@gentlemans-stack/core` umbrella package.
- Publishing `design-system`, `design-tokens`, `email-templates` or any todo or workspace package.
- Making `init-project.mjs` create projects that install the packages; that comes after 1.3.0.
- A `gentlemans-stack` project CLI.
- CommonJS builds of the libraries, bundling or minifying.
- Changing `iam-service` sign-in or its emulator setup.
- Opening the `USER_UNAUTHENTICATED` causes.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-26 | User: release 1.3.0 of the stack packages only, including the server creation package. Product migrations come later. |
| 2026-12-26 | User: no `core` umbrella package. |
| 2026-12-26 | User: include the Firebase Auth emulator mode, and it must be impossible to enable by accident in production. |
| 2026-12-26 | User: one branch and one pull request for the whole plan; roster haiku, sonnet, opus through `claude-agent`. |
| 2026-12-26 | User: products drop `sync-from-stack` and install everything with pnpm. The set grows from 9 to 22 packages, plus a lint config package and a scripts package, all in 1.3.0. |
| 2026-12-26 | User: skills, `.editorconfig` and `analysis_options.yaml` are copied once at project creation, not kept in sync. |
| 2026-12-26 | User: the emulator provider requires `NODE_ENV` `development` or `test` and the emulator host. The planner's earlier `demo-` project ID rule is dropped, because squadcred uses its real project ID with the emulator. |
| 2026-12-26 | User: `server-setup` gets an optional favicon setting. |
| 2026-12-26 | Planner: compile with `tsc` and fix the import paths afterwards, because it needs no source edits and no new dependency. |
| 2026-12-26 | Planner: publish `1.3.0-rc.0` by hand first, so that the tag publishes 1.3.0 with provenance and confirms the trusted publishers within npm's 2-day limit. |
| 2026-12-26 | Planner: `app-errors` is a peer dependency so that a product has one `AppError` class. |
| 2026-12-26 | Planner: the shared scripts stay in `scripts/` and the package build copies them, so the stack's workflows, hooks and docs keep their paths. |
| 2026-12-26 | Planner: a generator uses `workspace:*` only for a stack package that is in the workspace, so the stack's own output does not change. |
| 2026-12-26 | User: the token generator goes into `@gentlemans-stack/scripts`; the generators write a starter `tokens.json` and fonts that the product owns. No UI library is published. |
| 2026-12-26 | User: the names `@gentlemans-stack/scripts` (command `stack-scripts`) and `@gentlemans-stack/biome-config` are confirmed. |
| 2026-12-26 | User: `init-project` creating projects that install from npm comes after 1.3.0, once one product has moved. |
| 2026-12-26 | Phase 1: a clean build of the services took 7 s before and 8 s after the library build targets; the `iam-service` bundle grew from 168,069 to 168,264 bytes and `todo-service` from 121,500 to 121,695 (the favicon option). |
| 2026-12-26 | Packages that have `@orpc/server` as a peer also declare `@opentelemetry/api` as an optional peer, because the types of `@orpc/*` import it. |
| 2026-12-26 | The build fails when published code imports a package the manifest does not list, and `pack-smoke` runs a package's `smoke.mjs` in the installed project. |
| 2026-12-26 | Phase 2: with the stack packages installed and kept external, ioredis recorded no spans, because an ES module `import` skips the require hook. `startObservability` now loads ioredis once with `require`. The `observability` smoke covers a bundled and an external CommonJS service. |
| 2026-12-26 | `pack-smoke` takes `--with <package-dir>` for packages a smoke needs beyond the package's own dependencies. |
| 2026-12-26 | Published declarations carry the `@types` package of what they import, such as `@types/nodemailer`; `@types/react` is an optional peer. |
| 2026-12-26 | User: the `observability` smoke starts MongoDB with `mongodb-memory-server`, so CI checks MongoDB spans too. |
| 2026-12-26 | Phase 4: open question for the user, whether the emulator provider should also refuse when `K_SERVICE` (Cloud Run) is set. Built to the agreed guard: `NODE_ENV` and the emulator host. |
| 2026-12-26 | Phase 5: `docs-lint` is not in `@gentlemans-stack/scripts`. In a plain project it fails on the stack's own README, AGENTS and skill-eval rules. No generator runs or copies it; only comments in the `docs-site` templates name it. |
| 2026-12-26 | Phase 5: `build-package.mjs` copies the files a package lists in `npmCopy` instead of compiling, for packages with no TypeScript. |
| 2026-12-26 | Phase 5: the commands are `bump`, `check-built-links`, `decode-stack`, `docker-build`, `docker-run`, `docker-sync-deps`, `flutter-<script name>`, `flutter-stop-hook`, `keep-source-maps` and `serve-static`. The new packages start at 1.2.0, like the other packages. |
| 2026-12-26 | Phase 5: `init-project` leaves the name `gentlemans-stack.config.json` as it is, because the installed scripts read that name. |
| 2026-12-26 | Phase 5: `cleanup-gcp --dry-run` still lists resources with `gcloud` (read-only, unchanged), so its smoke only runs `--help`. |
| 2026-12-26 | For Phase 8: `bump` skips `platforms/*/*`, so `cloud-run` and `auth-firebase` would not be bumped. |
| 2026-12-26 | For Phase 7: `docs-site` template comments still mention `docs-lint`, and `init-project --skip-install` leaves the stack's `orgId` in `gentlemans-stack.config.json`. |
| 2026-12-26 | Phase 6: `build-package.mjs` packs the plugin too, through `npmCopy` globs, `npmCatalog` (writes the catalog versions) and a `require()` import check for CommonJS; no second packer. |
| 2026-12-26 | Phase 6: the coverage fix for telemetry services (`src/instrument.ts` and the sign-in failure callback left out) applies only outside a stack workspace, so in-stack output stays byte-identical. In the stack such a new service still misses its thresholds. |
| 2026-12-26 | Phase 6: `gentlemans-stack.config.json` takes a `scope` key. |
| 2026-12-26 | Phase 6: the `@nx/*` peers are published at the catalog's exact version. |
| 2026-12-26 | Phase 6: the outside test regenerates the pruned lockfile before the Docker build, because Nx cannot prune packages installed from tarball overrides. |
| 2026-12-26 | Phase 7: an app generator runs `scripts/...` where the file is in the workspace and `stack-scripts` otherwise. The stack's generator output is unchanged, except that `docs-site` now pins `@tanstack/start-static-server-functions` 1.167.47 and its patch, as `apps/docs` does. |
| 2026-12-26 | Phase 7: outside the stack the web app and docs site get an explicit `nx:run-commands` executor and a `dev` target. Without `@nx/vite` their `build` target reported success and wrote nothing. |
| 2026-12-26 | Phase 7: "no token generator" now means a `ui-libs/design-tokens` without `src/tokens.json`, or with nothing to generate from it; with no folder at all a starter is written. The starter is the stack's own tokens and fonts, carried in the plugin tarball. |
| 2026-12-26 | Phase 7: the token generator stays at `ui-libs/design-tokens/scripts/generate.mjs`; the `stack-scripts` build copies it from there. |
| 2026-12-26 | Phase 7: `project-files` bundles its own generic copies of the 8 skills, so `.claude/skills` is unchanged and no eval was run. A spec checks names and stack-only paths, not wording, so the copies can drift. Whether to merge them into one source is the user's call. |
| 2026-12-26 | Phase 7: `init-project` writes the new `orgId` into the config even when the example app keeps its bundle ID, and no longer deletes the link-check scripts, which `stack-scripts` publishes. |
| 2026-12-26 | Phase 7: `outside-smoke` type-checks and tests before it builds, because esbuild empties the `dist` that `tsc --build` writes to. |
| 2026-12-26 | Phase 7 ticked. User: the emulator provider also refuses when `K_SERVICE` is set; the `stack-scripts` command names stay; a new telemetry service gets its coverage exclusions inside the stack too; the `@nx/*` peers publish with `^`. |
| 2026-12-26 | Phase 8: `bump` and the other workspace readers use `scripts/lib/workspace.mjs`, which now honours `!` patterns. |
| 2026-12-26 | Phase 8: `release-plan` counts every publishable package a plugin's `generators/` names in quotes as its dependency. So v1.3.0 reports `brand-assets`, which `mobile-app` writes as `^1.3.0`: it needs a 1.3.0 changelog entry (Phase 9), against that phase's "no entry". |
| 2026-12-26 | Phase 8: a package is new, for `first-publish`, while npm has no version of it other than release candidates. `--version` must be a release candidate. |
| 2026-12-26 | Phase 8: npm does not prompt for two-factor when its output is captured, so `first-publish --trust` repeats `npm trust list` with the terminal on `EOTP`. The `npm trust` flags match the npm 12 docs; this was not run against the registry. |
| 2026-12-26 | Phase 8: in `release.yml` the smokes are a separate `smoke` job that `publish` needs, so the packages they install never run in the job with `id-token: write`. The 30-minute limits stay: locally, uncached, `pack-smoke` took 93 s and `outside-smoke` 100 s. |
| 2026-12-26 | Phase 8: `init-project` also removes the README lines that run a removed publish target, and keeps `release.yml`. A copy now has no publishable package, so `release-plan` rejects a `v*` tag there; whether to drop the release workflow and hook from copies is the user's call. |
| 2026-12-26 | Phase 9: `brand-assets` gets a 1.3.0 entry after all, because `mobile-app` writes `brand-assets ^1.3.0` into products. |
| 2026-12-26 | A release is rehearsed against a local Verdaccio (`source:local-registry`, Nx `@nx/js:verdaccio` with `location: "none"` so npm and yarn settings are untouched). `init-project` now removes it, `release.yml`, `release-plan`, `first-publish` and the pre-push tag check from a copy, which replaces the Phase 8 choice to keep `release.yml`. |
| 2026-12-26 | Phase 10: the 24 new packages are on npm at `1.3.0-rc.0` and pass the smokes installed from the registry. On the first generator run one service answered its health route with 403; the full rerun passed, cause unknown. |
