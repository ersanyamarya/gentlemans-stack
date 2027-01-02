# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Cursor, Copilot) and humans working in this repository. `CLAUDE.md` imports this file and adds the Claude Code specifics.

## Commands

```bash
pnpm install
pnpm fix                          # format and lint (Biome via ultracite); a pre-commit hook runs it too
pnpm typecheck                    # all projects
pnpm nx test <project>            # one project's tests
pnpm nx affected -t typecheck,test
pnpm check:mutations              # breaks your changed lines and lists the breaks no test notices (CI runs it on pull requests)
pnpm verify                       # typecheck, check, IAM boundary check, layer check, scripts page check, build, bundle-dependency sync
node scripts/checks/docs-lint.mjs        # after any docs change
pnpm review:focus                 # what a reviewer should read first in your changes; put it in the pull request
pnpm eval:skills --tag <skill>    # test a skill you changed with real model calls (costs plan usage; .claude/evals/README.md)
pnpm docs:scripts                 # rebuild docs/scripts.md after you add or change a script's header comment
pnpm test:scripts                 # the node:test suites in scripts/ (CI runs them after pnpm verify)
pnpm release:check                # before a release tag: gates, every product variant, fresh projects' CI with act (docs/ci-cd.md)
node scripts/release/release-plan.mjs v1.2.0 --ref HEAD   # dry run of a release: versions, changelogs, packages it would publish
pnpm docs:build                   # the static docs site in apps/docs (docs:dev to preview; the maintainer publishes it)
node scripts/project/init-project.mjs --help   # turn a fresh download into your own project (README, Getting started)
```

Run tasks through `pnpm nx`, and ask a generator before hand-copying code
(`pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run`). Prefer a code graph over grepping and reading whole files
when one is installed, and load the skill under `.claude/skills` that matches the task (endpoint, form, repository tests,
Flutter page). [docs/README.md](docs/README.md) says which doc answers what.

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

Nx monorepo, layered bottom-up: `models/` (portable schemas), then `libs/` (foundation and contract machinery) and
`connectors/` (isolated infrastructure adapters), then `contracts/` (public service APIs) and `domains/` (Mongoose
repositories), then `services/` and `apps/` (composition roots). [docs/architecture.md](docs/architecture.md) indexes one page
per part (layers, request lifecycle, identity, errors, observability, tokens, forms, platforms, generators); the reasons
for each choice are in [docs/principles.md](docs/principles.md) and [docs/stack.md](docs/stack.md) and their sub-pages.

Rules to follow.

- The core never imports a cloud. Code for one cloud lives in `platforms/<cloud>/<pkg>`, and only `services/` and `apps/`
  import it (`pnpm check:layers` checks this). Keep each vendor SDK behind its own subpath export.
- `ui-libs/design-tokens` (`tokens.json`) is the only place colors, radii, fonts and motion are defined. Generated outputs
  are never hand-edited.
- A project has one sign-in method, Better Auth or Firebase, named in `services/iam-service/src/lib/sign-in/index.ts`.
  Method-specific code stays in that folder's `better-auth/` or `firebase/`. A new method-specific file or doc section also
  goes in `scripts/project/lib/identity.mjs`, so `init-project` removes it from projects that did not choose it.
- Only `services/iam-service` reads Better Auth's collections (`pnpm check:iam-boundary`). Every service shares one
  MongoDB database, so a domain owns collections, not a database.
- Every observability API is a no-op when `OTEL_SDK_DISABLED=true`, which tests set.
- The `todo-*` projects (a model, contracts, a domain, a service and a web app) are the worked example. While they are
  here, point a generator at them and diff against them; without them, use the workspace chain: `models/workspace-model`,
  `contracts/workspace-contracts`, `domains/workspace-domain` and `services/iam-service`. Do not hand-copy a real product's code.

New endpoint: model, then contract, then repository method, then handler, then the docs, as in
[docs/adding-an-endpoint.md](docs/adding-an-endpoint.md). New Flutter app: see
[docs/adding-a-mobile-app.md](docs/adding-a-mobile-app.md). Generator flags (`--auth`, `--observability`, `--platform`,
`--deploy`) are in [docs/generators.md](docs/generators.md).

## Conventions

- **Forms** are one `*-form.tsx` file: a Zod 4 schema annotated with `ui.*` (`@gentlemans-stack/design-system/form`), an optional `defineLayout`, and `useAppForm({ schema, onSubmit })` with `<SchemaFields />`. Labels and messages are `() => m.key()` functions so they follow the locale; `ui.*` goes outermost and never in `models/*`; only `design-system/src/form/` imports `@tanstack/react-form`. Shared rules live in `apps/<app>/src/lib/form-schemas.ts`; tables use `DataTable`; single-field forms stay on `useState`. The recipe, widget table and gotchas are in the `form-builder` skill.
- **GitHub Actions** live in `.github/`: composite actions in `.github/actions/<name>/`, reusable workflows named `_*.yml`
  at the top of `.github/workflows/` (GitHub loads no subfolders), and thin entry workflows that call them. Every workflow
  sets `permissions: contents: read` and widens it per job; never use `pull_request_target`. Run `actionlint` before pushing.
  Pull requests restore caches and only `main` saves them ([docs/ci-cd.md](docs/ci-cd.md)).
- **Commit messages**: `type(scope): Summary` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`), imperative, first word
  capitalized, no trailing period, and no emoji. Older commits start with one; new ones do not.
- **Factory functions, never classes**. Write `createX(deps) => ({ …methods })`, with dependencies as a
  single named-params object.
- **Brand source files live in `docs/brand/`**: `mark.svg` (a square with no padding) and `brand.identity.json` are the only hand-made brand files. `pnpm brand` draws the lockup, favicons, cards (built-in or project layouts), the React `LogoMark` and `LogoLockup`, the Storybook and API-reference icons and the Flutter icons from them, for every app that has a `brand.targets.json`; run it by hand, never in CI. Never edit a generated file, keep a copy of the logo in an app, or write a font name in code ([docs/brand/README.md](docs/brand/README.md)).
- **Fonts ship inside the app, never from a CDN.** Every typeface is a font file in `ui-libs/design-tokens/fonts/`, declared in
  `tokens.json` and bundled by the generator (WOFF2 for web, TTF copied into each Flutter app). No Google Fonts, Typekit or other
  hosted `<link>`, `@import` or package; a new web app or Flutter app gets its fonts from the tokens, never from a URL.
- **Package names**: every workspace package is `@gentlemans-stack/<name>` for imports and `package.json`, and its Nx project
  name is the short `<name>` (`pnpm nx run workspace-model:test`). Docs use the short name for a package and the scoped name only in imports.
- **Object keys sorted alphabetically** throughout (Zod shapes, Mongoose fields, log payloads).
  Biome/ultracite enforces this; `pnpm fix` reorders for you.
- **Formatting**: tabs, 132-char lines, Biome via ultracite. A `lefthook` pre-commit hook runs
  `ultracite fix` on the staged files. Do not hand-format.
- **Git hooks** (`lefthook.yml`) give fast feedback and CI stays the gate; `--no-verify` skips them. Pre-commit runs
  `ultracite fix` on the staged files, `docs-lint` when markdown is staged, `scripts-doc` when a script is staged and `actionlint` when a workflow is staged (install it with
  `brew install actionlint`; the job is skipped without it). Pre-push runs `scripts/release/release-plan.mjs --from-push`, which
  rejects a pushed `v*` tag whose versions or changelogs are not ready, then `pnpm verify`, then the script tests when `scripts/` changed,
  then the tests of the projects the push affects (`nx affected` against `origin/main`). They check the working tree and take
  about 15 seconds.
- **Shared lint and format config**: `tools/biome-config/biome.shared.jsonc` (`@gentlemans-stack/biome-config`), `.editorconfig` and every Flutter app's `analysis_options.yaml`
  (`lint/strict`) are identical across gentlemans-stack projects; change them in the stack. Ultracite's rules apply as shipped:
  The Biome file holds the formatter (tabs, 132 columns, code files only) and one retuned rule, `useConsistentTypeDefinitions`
  set to `type`, so an object shape is a `type`, not an `interface`. `biome.jsonc` keeps only this repo's ignores for generated files, the Playwright
  `useConsistentTestIt` override and the presets it lists itself (Biome doesn't follow an `extends` inside an extended file). A
  rule Biome gets wrong is silenced on that line with `biome-ignore` and the reason, never in the config.
- **Tests must fail when the code breaks.** Every package has a coverage minimum in `vitest.config.mts`, and `pnpm check:mutations`
  checks the changed lines. Fix a failure with a test. Never lower a limit, and use `// Stryker disable next-line all: <reason>`
  only when the break changes nothing anyone could see ([docs/ci-cd.md](docs/ci-cd.md#checking-the-tests)).
- **Skills are tested like code.** A new skill in `.claude/skills` needs a trigger case in `.claude/evals/triggers/<skill>`, and
  `docs-lint` fails without one or when a skill, `AGENTS.md` or `CLAUDE.md` names a repo path that is gone. After you change a
  skill, ask before you run `pnpm eval:skills --tag <skill>`: it makes real model calls ([.claude/evals/README.md](.claude/evals/README.md)).
- **The public skill** (`skills/gentlemans-stack/SKILL.md`) is what a user's agent reads about the stack; it is one file, because the
  homepage prompt gives its address. Update it when a generator, an `init-project` flag or a docs page it names changes
  (`scripts/checks/public-skill.test.mjs` catches removals). The eval plugin loads it through `.claude/public-skills`, not as a
  repo skill.
- **Pull requests** fill `.github/pull_request_template.md`: why, where to look, what was and was not checked, and the output of
  `pnpm review:focus`. Explain every line it lists under a loosened check.
- **Set up every new git worktree before it runs the app or the e2e tests**, however it was made (`git worktree add` or a
  harness's own worktree tool): inside it run `pnpm install`, then `node scripts/infra/worktree-env.mjs <number>` (1 to 15, unused
  by other worktrees; needs `pnpm infra:up`). Without that, ports and the database are shared, and Playwright reuses a server that
  is already running, so e2e in one worktree can test another worktree's code and pass.
- **Scripts that ship**: `tools/stack-scripts` publishes the files its `package.json` lists from `scripts/` as `stack-scripts <command>`, and
  `platforms/gcp/cloud-run` publishes its shell scripts as bins. They find the project with `scripts/lib/project.mjs` and take its names
  from `gentlemans-stack.config.json`; never use a script's own path as the project root or hardcode an app name in one.
- **Logging** via `evlog` only, with no `console.log`. Request-scoped logger from context; module-level
  `topLogger` at startup.
- **Workspace dependencies** are added with pnpm, never by editing `package.json` or adding `tsconfig` paths:
  `pnpm add @gentlemans-stack/<name> --filter @gentlemans-stack/<consumer> --workspace`, then `pnpm nx sync`.
- **External dependencies** used by any workspace package must also be listed in the root
  `package.json` `devDependencies`, using the shared pnpm catalog entry.
- **Public IDs and dates are serialized**. Model packages validate strings; domains convert
  Mongoose `ObjectId`/`Date` values at repository boundaries.
- **Barrel files are allowed** for intentional package public entry points. Use subpath exports
  (`@gentlemans-stack/contract-kit/errors`) when they communicate distinct concerns.
- New connectors/models/contracts/domains/services/web apps are **generated**, not hand-copied. See
  `tools/nx-plugin`'s generators and the `nx-generate`-style skills below.
- Shared generator mechanics belong in `tools/nx-plugin/generators/shared`; keep package-specific
  dependencies, source templates, and runtime configuration in the owning generator.

## Keeping the docs current

Documentation is part of the change, not a follow-up:

| File                          | Update it when…                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------- |
| `AGENTS.md` (this file)       | A convention is established or abandoned, or a rule agents must follow changes |
| `docs/overview.md`            | An app or service is added or removed, or what the stack ships changes |
| `docs/architecture.md`        | A how-it-works page is added, renamed or removed (it is the index) |
| `docs/layers.md`              | A layer's responsibility or a fallow zone rule changes |
| `docs/request-lifecycle.md`   | A middleware is added, removed or reordered in a service's chain |
| `docs/identity.md`            | Sign-in, sessions between services, workspace roles or intents change |
| `docs/errors.md`              | A public error code or the error path changes |
| `docs/observability.md`       | Telemetry, the Collector or what is redacted changes |
| `docs/tokens.md`              | A token output or the token generator changes |
| `docs/forms.md`               | The form builder's API or rules change |
| `docs/platforms.md`           | A platform package is added or a cloud rule changes |
| `docs/sync-engine.md`         | The Flutter app's sync engine's rules, its limits, or the outbox guidance change |
| `docs/git-hooks.md`           | `lefthook.yml` changes (the page and `docs/diagrams/git-hooks.svg`) |
| `docs/ci-cd.md`               | A workflow, a job, a cache or a required check changes |
| `docs/brand.md`, `docs/brand/README.md` | A brand source file or `pnpm brand` target is added, moved or removed, or the logo regeneration steps change |
| `docs/capture.md`, `tools/capture/SPEC.md` | A `capture.yaml` key, step, driver, device kind, video profile or harness protocol changes, or the format version changes |
| `docs/generators.md`          | A generator or a generator flag is added or changed |
| `docs/scripts.md`             | Never by hand: it is built from the header comment of each script under `scripts/`. Add or change the comment, then run `pnpm docs:scripts` |
| `docs/adding-an-endpoint.md`  | The endpoint recipe changes |
| `docs/adding-a-mobile-app.md` | The mobile-app generator or the rename steps change |
| `README.md`                   | Setup steps, required env vars, commands, or the project layout changes           |
| `docs/stack.md` and `docs/stack-*.md` | A library or tool choice is made or reversed (the entry goes in its area's sub-page, the row in the index table) |
| `docs/principles.md`, `code-design.md`, `correctness.md`, `anti-patterns.md` | A principle or a layering rule is added, changed or dropped |
| `docs/backlog.md`             | Planned work is started, finished (delete its entry) or newly agreed |
| `docs/learnings.md`           | You hit a tool quirk, a false positive or a root cause that a future developer would trip on again. Newest first, short. Decisions and why one approach beat another go to trail instead (`trail note`, saved in `.trail/learnings/`), not here. |
| `<package>/README.md`         | A repository method or public API in that package is added, removed, or changes signature |

State only what you have verified in the repo, with no invented version floors or commands. A stale
instruction is worse than a missing one; delete rather than leave it dangling.

Before you finish a docs change, run `node scripts/checks/docs-lint.mjs` (required headings, relative links, and `pnpm` and `node` commands that still exist).

# General Guidelines for working with Nx

The Nx Claude plugin (and its MCP server) is deliberately not installed, to keep every session's context small; the
`nx-workspace` skill and the CLI cover the same ground. Don't re-run `nx configure-ai-agents`: it would re-add the plugin.

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - check `--help` first when unsure (`pnpm nx g <generator> --help`, `pnpm nx show project <name> --json`);
  use context7 for Nx docs beyond that
- New code starts from this repo's generators (`pnpm nx g @gentlemans-stack/nx-plugin:<generator>`); run with `--dry-run` first