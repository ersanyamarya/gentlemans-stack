# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Implementation principles

Remember, before writing any code:

1. Does this need to exist?   → no: skip it (YAGNI)
2. Already in this codebase?  → reuse it, don't rewrite
3. Standard library does it? → use it
4. Native platform feature?   → use it
5. Installed dependency?      → use it
6. One line?                  → one line
7. Only then: the minimum that works → If reusable, write it in a shared file/widget.

## Architecture

Nx monorepo, layered bottom-up: `models/` (portable schemas) → `libs/` (foundation and contract
machinery) / `connectors/` (isolated infrastructure adapters) → `contracts/` (public service APIs)
/ `domains/` (Mongoose repositories) → `services/`/`apps/` (composition roots). Beside that core, `platforms/<cloud>/<pkg>`
holds code that only makes sense on one cloud (`platforms/gcp/auth-firebase`: Firebase `AuthProvider`s on `libs/auth`; `platforms/gcp/cloud-run`: Cloud Run deploy and
cleanup scripts, bash, not an Nx project, built on the core `docker:build` target).
A platform package may import `libs/`/`connectors/`/`models/`; only `services/` and `apps/` import a platform, the core
never does (fallow `platforms` zone, `boundary-violation: error`, checked by `fallow architecture --boundaries`).
Keep each vendor SDK behind its own subpath export so a service that doesn't use it never loads it. `ui-libs/design-tokens` (`tokens.json`) feeds both the
web `ui-libs/design-system` and every Flutter app under `apps/` (generated, never hand-edited). The stack choices
and reasoning live in [docs/opinions.md](docs/opinions.md). `models/todo-model` →
`contracts/todo-contracts` → `domains/todo-domain` → `services/todo-service` →
`apps/todo-ui` is the live worked example: point a generator at it, diff against it, don't
hand-copy a real product's code.

`services/iam-service` is the identity service, and also serves `contracts/workspace-contracts` (workspaces, members,
invitations; data in `domains/workspace-domain`): Better Auth, mounted at `/api/auth` through the `mounts` seam of
`libs/server-setup` (which also merges Better Auth's OpenAPI into `/docs`). It owns the `user`, `session`, `account` and
`verification` collections; every service shares one `gentlemans-stack` MongoDB database and one `MONGO_URI`, so a domain
owns collections, not a database. Local Mongo is a single-node replica set because Better Auth uses transactions.

### Adding an endpoint (using Todo as the reference)

1. Add portable resource fields to `models/<x>-model`, keeping IDs and dates serialized.
2. Add/extend the procedure in `contracts/<x>-contracts`, composing model schemas and
  `libs/contract-kit` conventions. New public error codes go in `models/app-error-model`.
3. Add the repository method in the owning `domains/<x>-domain` package
   (`<x>.repository.ts` + its Mongoose schema) — see the `domain-repository-tests` skill.
4. Implement the handler in `services/<x>-service/src/lib/handlers/`, wired through
   `implement(contract).$context<RequestContext>()`, guarded by `requireRole(...)` from
   `libs/auth` where needed. A workspace-scoped procedure instead declares `intent` in its contract `.meta()` and goes
   through `createRequireIntent` (intents and `ROLE_INTENTS` live in `models/workspace-model`); a procedure that changes something also declares `audit: { action, changes?, target? }` beside `intent`, and the `createAuditMiddleware` from `domains/audit-domain` (placed before the intent guard) records it, with actions in `models/audit-model` — see the `service-handler-tests` and `api-endpoints` skills. Public or
   abuse-prone procedures get a `rateLimit` meta in the contract (`libs/rate-limit`; Todo `create` is the example).
5. Typecheck/test affected layers, then check the generated spec at `/docs`.
6. Update docs in the same change — see below.

`libs/observability` is the OpenTelemetry layer (traces, metrics and logs over OTLP to the local Collector and Grafana in
`LOCAL_INFRA`; its README lists subpaths and env vars). A service loads it as a second esbuild entry, `src/instrument.ts`,
with `node --require ./instrument.js main.js`; `apps/todo-ui` starts `/web` from the root route. Every API is a no-op when
`OTEL_SDK_DISABLED=true`, which tests set.

`deployable-service` also takes `--auth=dev|iam` (default `dev`, the placeholder `createDevAuthProvider`; `iam` resolves callers through IAM's session endpoint with `createIamSessionAuthProvider` and adds `<PREFIX>_IAM_URL`, `_IAM_TIMEOUT_MS`, `_IAM_SESSION_CACHE_TTL_MS`). `pnpm check:iam-boundary` fails when code outside `services/iam-service` reads Better Auth's collections.

`deployable-service` and `deployable-web-app` take `--observability=otel|none` (default `otel`: adds the dependency,
`src/instrument.ts`, the build entry and `serve` flag, the Dockerfile `--require`, the log drain and span middleware; for the app,
the root-route start-up and `VITE_OTEL_COLLECTOR_URL`). `deployable-service` also takes `--platform=gcp|none` (adds `@gentlemans-stack/auth-firebase` as a dependency and tsconfig
reference) and `--deploy=cloud-run|none` (needs `--platform=gcp`; writes `services/<x>/cloud-run.config.sh` and a `deploy` target
running `platforms/gcp/cloud-run/deploy-cloud-run.sh`). Both default to `none`, so the core stays cloud-free. There is no
generator for a `platforms/<cloud>/<pkg>` package yet; hand-write it like `platforms/gcp/auth-firebase`.

### Adding a mobile app

`pnpm nx g @gentlemans-stack/nx-plugin:mobile-app <name> [--platforms=ios,android,web,macos] [--syncApi] [--codegen]` (targets: [docs/flutter-targets.md](docs/flutter-targets.md); needs the Flutter SDK; `--skipFlutter`
writes files only). It creates `apps/<name>` as a Flutter project wrapped by `project.json`
(`pnpm nx run <name>:analyze|test|format|run`), a theme generated from `ui-libs/design-tokens`, and a
Design tokens screen, wired through a `go_router` router (`lib/core/router`) and `package:logging` (`lib/core/logging`);
`apps/todo-mobile` is the worked example (shell only, no API calls yet; add screens with the `add-flutter-page` skill). Edit
`ui-libs/design-tokens/src/tokens.json`, then `pnpm nx run design-tokens:generate` rewrites
`app_tokens.g.dart` + bundled fonts in every Flutter app, the web `tokens.css` (WOFF2 fonts compressed from the TTFs),
`apps/email-templates/src/email-tokens.g.ts` (literal colors, since mail clients ignore CSS variables) and
`docs/design-tokens.md`; `design-tokens:generate-check` catches drift. Status colors (danger/info/success/warning, each
base/on/container/onContainer) map to shadcn (`bg-success`, `bg-destructive-container`) and Material (`error*` roles plus
`context.status` for the rest). Any `ui-libs/*` design system whose
`globals.css` imports `./tokens.css` gets its own generated copy (new design systems from `deployable-web-app` do).
`pnpm nx g @gentlemans-stack/nx-plugin:mobile-app-rename <name> [--newName] [--orgId] [--appName]` changes the folder, Nx
project, Dart package, bundle id / `applicationId` or display name everywhere (use `--dry-run` first; bundle id changes are a new app identity on the stores). See the `flutter-quality-gate` skill. Web
twin of the tokens screen: `/design` in `apps/todo-ui`.

## Conventions

- **Forms** are one `*-form.tsx` file: a Zod 4 schema annotated with `ui.*` (`@gentlemans-stack/design-system/form`), an optional `defineLayout`, and `useAppForm({ schema, onSubmit })` with `<SchemaFields />`. Labels and messages are `() => m.key()` functions so they follow the locale; `ui.*` goes outermost and never in `models/*`; only `design-system/src/form/` imports `@tanstack/react-form`. Shared rules live in `apps/todo-ui/src/lib/form-schemas.ts`; tables use `DataTable`; single-field forms stay on `useState`. The recipe, widget table and gotchas are in the `form-builder` skill.
- **Factory functions, never classes** — `createX(deps) => ({ …methods })`, dependencies as a
  single named-params object.
- **Object keys sorted alphabetically** throughout (Zod shapes, Mongoose fields, log payloads) —
  Biome/ultracite enforces this; `pnpm fix` reorders for you.
- **Formatting**: tabs, 132-char lines, Biome via ultracite. A `lefthook` pre-commit hook runs
  `pnpm fix` automatically — don't hand-format.
- **Shared lint and format config**: `biome.shared.jsonc`, `.editorconfig` and every Flutter app's `analysis_options.yaml`
  (`lint/strict`) are identical across gentlemans-stack projects; change them in the stack. `biome.jsonc` keeps only this
  repo's ignores and overrides, and lists the ultracite presets itself (Biome doesn't follow an `extends` inside an extended file).
- **Logging** via `evlog` only — no `console.log`. Request-scoped logger from context; module-level
  `topLogger` at startup.
- **External dependencies** used by any workspace package must also be listed in the root
  `package.json` `devDependencies`, using the shared pnpm catalog entry.
- **Public IDs and dates are serialized** — model packages validate strings; domains convert
  Mongoose `ObjectId`/`Date` values at repository boundaries.
- **Barrel files are allowed** for intentional package public entry points. Use subpath exports
  (`@gentlemans-stack/contract-kit/errors`) when they communicate distinct concerns.
- New connectors/models/contracts/domains/services/web apps are **generated**, not hand-copied — see
  `tools/nx-plugin`'s generators and the `nx-generate`-style skills below.
- Shared generator mechanics belong in `tools/nx-plugin/generators/shared`; keep package-specific
  dependencies, source templates, and runtime configuration in the owning generator.

## Agent tooling

`trail`, `context7` and the `context-mode` plugin are installed globally, so the repo's `.claude/settings.json` and
`.mcp.json` must not repeat them (they would load twice). The tracked `.mcp.json` holds the project servers (`fallow`,
`chrome-devtools`, `shadcn`) as unpinned `npx -y <pkg>@latest` commands, with no secrets. Generic skills come from
agentry-labs bundles (`global`, `flutter`, `mongodb`, `web`); stack-specific skills live in `.claude/skills` here.

Project hooks (tracked `.claude/settings.json`): `pnpm run fix --skip=correctness/noUnusedImports --skip=types` after Write/Edit (the type-aware rules cost
~10s per run, so they run only in `pnpm run check` and the pre-commit hook), and a Stop hook,
`scripts/agent-hooks/flutter-stop.mjs`, that formats, fixes and analyzes only the Flutter apps with changed `.dart` files.
It never blocks the agent and does nothing when no Dart file changed. Prerequisites are listed in the README under "Agent tooling".

## Skill hand-offs

Four generic skills come from agentry-labs, so this repo records the stack facts they rely on:

- **flutter-quality-gate**: per app run `pnpm nx run <app>:format`, `:analyze`, `:test`, and
  `pnpm nx run design-tokens:generate-check` when `tokens.json` or a theme file changed. Never hand-edit
  `lib/core/theme/app_tokens.g.dart` or `assets/fonts/`.
- **shadcn**: `ui-libs/design-system` is the only package with a `components.json`; pass `-c ui-libs/design-system`.
  Apps such as `apps/todo-ui` consume it as a `workspace:*` dependency and need a matching `@` alias in their
  `vite.config.mts` (the package uses `@/*` internally; the rest of the repo uses relative imports).
- **sync-docs-from-diff**: the "Keeping the docs current" table below is the doc-ownership map it follows.
- **run-fallow**: config is `.fallowrc.json`. Its `ignoreDependencies` are packages a service bundle keeps (see
  `docs/learnings.md`); run `node scripts/sync-bundle-dependencies.mjs <service> --check` before removing one.

## Keeping the docs current

Documentation is part of the change, not a follow-up:

| File                          | Update it when…                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------- |
| `CLAUDE.md` (this file)       | A layer's responsibility shifts, a convention is established/abandoned, or the endpoint recipe changes |
| `README.md`                   | Setup steps, required env vars, commands, or the project layout changes           |
| `docs/opinions.md`            | A stack-level choice (library, layering rule) is made or reversed                 |
| `docs/backlog.md`             | Planned work is started, finished (delete its entry) or newly agreed |
| `docs/learnings.md`           | You hit a tool quirk, a false positive or a root cause that a future developer would trip on again. Newest first, short. Decisions and why one approach beat another go to trail instead (`trail note`, saved in `.trail/learnings/`), not here. |
| `<package>/README.md`         | A repository method or public API in that package is added, removed, or changes signature |

State only what you have verified in the repo — no invented version floors or commands. A stale
instruction is worse than a missing one; delete rather than leave it dangling.

Before you finish a docs change, run `node scripts/docs-lint.mjs` (required headings, relative links, and `pnpm` and `node` commands that still exist).

# General Guidelines for working with Nx

The Nx Claude plugin (and its MCP server) is deliberately not installed, to keep every session's context small; the
`nx-workspace` skill and the CLI cover the same ground. Don't re-run `nx configure-ai-agents`: it would re-add the plugin.

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - check `--help` first when unsure (`pnpm nx g <generator> --help`, `pnpm nx show project <name> --json`);
  use context7 for Nx docs beyond that
- Scaffolding uses this repo's generators (`pnpm nx g @gentlemans-stack/nx-plugin:<generator>`); run with `--dry-run` first