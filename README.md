# Gentleman's Stack

[![Gentleman's Stack: good manners for AI-native code](apps/docs/public/og-image.png)](https://gentlemans-stack.sanyamarya.com)

**Good manners for AI-native code.**

A production-grade foundation for a SaaS product built with AI: web, mobile and APIs in one Nx + pnpm monorepo, with
sign-in, an admin portal and workspaces already built, and written rules your assistant follows. Vibing with values.

It is a boilerplate, not a framework and not a product. No product code ships here. The Todo chain
(`models/todo-model` → `contracts/todo-contracts` → `domains/todo-domain` → `services/todo-service` → `apps/todo-ui`) is a
worked example to generate from and diff against.

Gentleman's Stack is made by [Sanyam Arya](https://sanyamarya.com).

## What you get

| Area | Included |
| --- | --- |
| Backend | Contract-first Hono + oRPC services over MongoDB, a generated OpenAPI spec and `/docs`, Redis cache, per-procedure rate limits, security headers |
| Identity | One IAM service that keeps sessions with Better Auth. A new web product uses Better Auth (two-factor, passkeys, GitHub and Discord linking, account deletion); the app product uses Firebase sign-in (email, Google, Apple) |
| Admin | An admin portal to create users, change roles, ban, impersonate, set passwords, manage sessions and remove accounts |
| Workspaces | Soft tenancy: workspaces, members, invitations, intent-based roles, and an audit log with an Activity view, in one shared database. To call them teams or tenants, ask your AI assistant to rename them; `AGENTS.md` and the layer rules show it every place to change |
| Web | TanStack Start app, shadcn/ui design system, schema-driven forms from one Zod schema, en and de messages |
| Mobile | Flutter apps themed from the same design tokens as the web |
| Observability | OpenTelemetry from browser to Mongo, through a Collector into local Grafana (traces, logs, metrics) |
| Generators | Nx generators for models, contracts, domains, services, web apps and mobile apps, so new code is generated, not copied |
| AI-native | [AGENTS.md](AGENTS.md) rulebook, repo skills for every recurring task, a docs map, and small packages with one job each |

Every choice, and why it beat the alternatives, is in [docs/stack.md](docs/stack.md), and the ideas behind them are in [docs/principles.md](docs/principles.md). The same Markdown builds the documentation site at <https://gentlemans-stack.sanyamarya.com/>, from [apps/docs](apps/docs/README.md) (`pnpm docs:build`, then `pnpm docs:dev` to preview).

## What it is not

- Not one package: the shared code is on npm as `@gentlemans-stack/*`, and one command makes a project that installs it and owns the rest (see Getting started). There is a web product, in beta, and an app product ([choosing a product](docs/choosing-a-product.md)).
- Not tied to a cloud: the core has no provider. Google Cloud Run is an optional add-on under `platforms/gcp`.
- Not finished for production: the gaps (background jobs, billing and more) are listed in the
  [backlog](docs/backlog.md#production-readiness-gaps).
- Not ready for real health data: consent records, full deletion and export, read logs and more are
  [missing](docs/overview.md#what-is-missing). The privacy page is a template you must fill in.

## Requirements

- Node.js 26 (the Docker images use `node:26-alpine`; no `engines` field is pinned and `@types/node` targets v26)
- pnpm (the Docker images install 12.30.1 with npm, because Node 26 no longer ships corepack; install it with Homebrew, mise or npm)
- Docker, for the local MongoDB (a replica set, because Better Auth uses transactions), Redis and Grafana
- Flutter SDK (only for `apps/todo-mobile` and other mobile apps; `flutter` and `dart` on PATH)

## Getting started

Start your own project with one command. It downloads the repo without its history, asks for a name, scope, bundle id
and GitHub repo, makes a web project, installs the stack's shared packages from npm, leaves out Flutter and the stack's own
docs site, and starts a fresh git repository. `--product app` makes a Flutter app and a marketing website instead, with
Firebase sign-in and no admin screens ([choosing a product](docs/choosing-a-product.md)):

```bash
npx tiged ersanyamarya/gentlemans-stack my-app && node my-app/scripts/project/init-project.mjs
```

That downloads `main`, which can be ahead of npm; `init-project` then stops and names the missing packages. Add a version
(`"ersanyamarya/gentlemans-stack#v<version>"`) to get a published one; the [docs site](https://gentlemans-stack.sanyamarya.com/)
fills it in. Pass flags to skip the questions (`--slug`, `--scope`, `--name`, `--org-id`, `--repo`, or `--yes` for defaults),
`--workspace-name team` or `space` when a web product does not call them workspaces (code, files, routes, collections and UI
text are renamed), `--no-sign-in` for a web app with no sign-in or workspaces and one service of its own, `--allow-guests`
to let people use the app product without signing in, `--drop-example`
to leave out the sample feature (the apps stay), and `--dry-run` to print the plan first
(`node scripts/project/init-project.mjs --help`). The docs site also
fills in your project name. A `git clone` of the stack loses its history too (the script deletes
`.git` when `origin` is the stack's repo; `--keep-git` and `--reset-git` override that). The project's own docs site
comes back with `pnpm nx g @gentlemans-stack/nx-plugin:docs-site`. The result is your own project;
`pnpm exec stack-scripts update` brings it later releases ([upgrading](docs/upgrading.md)). To work on the stack itself, clone it instead and follow the steps
below.

With a coding agent, install the stack's skill ([skills/gentlemans-stack](skills/gentlemans-stack/SKILL.md)) with the
[skills CLI](https://github.com/vercel-labs/skills), or paste the prompt from the docs site's homepage, which needs no install:

```bash
npx skills add ersanyamarya/gentlemans-stack --skill gentlemans-stack
```

To work on the stack itself:

```bash
pnpm install
cp .env.example .env     # then set IAM_SERVICE_AUTH_SECRET to a random string of at least 32 characters
pnpm infra:up            # MongoDB, Redis, Mailpit, OpenTelemetry Collector, Grafana (LOCAL_INFRA)
```

Run the services and the web app, each in its own terminal:

```bash
pnpm nx serve iam-service    # sign-in, workspaces, invitations: http://localhost:33001/docs
pnpm nx serve todo-service   # the example API: http://localhost:33002/docs
pnpm nx dev todo-ui          # the web app: http://localhost:4200
```

Open `http://localhost:4200`, sign up, and create a workspace and a todo. `.env.example` documents every variable; the
IAM variables are listed in [services/iam-service/README.md](services/iam-service/README.md#configuration). `E2E_PASSWORD`
(at least 8 characters, never committed) is only for the `todo-ui:e2e` Playwright run (CI uses its own value, see [docs/ci-cd.md](docs/ci-cd.md)); see [apps/todo-ui/README.md](apps/todo-ui/README.md#tests).

To run a second copy from a git worktree at the same time, give it its own `.env`, with a number from 1 to 15 that no other
worktree uses:

```bash
git worktree add ../my-branch && cd ../my-branch
pnpm install
node scripts/infra/worktree-env.mjs 1   # ports +100 (web app on 4300), its own Mongo and Redis database
```

Every service answers on the same routes:

| Route | Description |
| --- | --- |
| `/` | Health check: service name, version, Mongo status |
| `/docs` | Interactive API reference (Scalar) |
| `/openapi.json` | Generated OpenAPI 3.1 spec |
| `/api/*` | REST-style endpoints |
| `/rpc/*` | oRPC endpoints for typed TypeScript clients |

Callers are authenticated through `iam-service` sessions; the todo-service README shows how another provider plugs in
([services/todo-service/README.md](services/todo-service/README.md)).

### Observability

`pnpm infra:up` also starts the Collector (OTLP on `localhost:4318`) and Grafana on `http://localhost:9300`
(`admin` / `admin`). Services send traces, metrics and logs to the Collector with no setup; open Grafana and it starts on the
Overview dashboard, linked to six more ([what each shows](LOCAL_INFRA/README.md)). A click in todo-ui shows up as one trace from the browser through the
service into Mongo. Optional env vars: `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SDK_DISABLED=true` (off) and, for todo-ui,
`VITE_OTEL_COLLECTOR_URL` and `VITE_RELEASE` (the release named in error reports). Web app and service errors are on the
Errors dashboard; [docs/observability.md](docs/observability.md#errors) explains them. See [libs/observability](libs/observability/README.md) and [LOCAL_INFRA](LOCAL_INFRA/README.md).

[![Overview dashboard in Grafana](docs/diagrams/dashboard-overview.webp)](docs/observability.md#dashboards)

## Starting a product

`sync-from-stack` is deprecated from 1.3.0. A product installs the stack's packages from npm with pnpm and copies the rest once.
What replaces each synced path:

| Synced path or replacement | Replacement in 1.3.0 |
|---|---|
| `libs`, `connectors`, `platforms/gcp`, `tools/nx-plugin` | The `@gentlemans-stack/*` packages on npm |
| `scripts/flutter`, `scripts/agent-hooks`, `scripts/lib/help.mjs`, the Docker, bump and dependency-sync scripts | Commands in `@gentlemans-stack/scripts` (`stack-scripts`) |
| `biome.shared.jsonc` | `@gentlemans-stack/biome-config` |
| `.claude/skills/*`, `.editorconfig`, `analysis_options.yaml` | Copied once by a new `project-files` generator |
| `tools/image-gen-tools` | `@gentlemans-stack/brand-assets`, already published |
| Replace `@gentlemans-stack/` with the product's scope | Not needed: imports keep `@gentlemans-stack/`, and generators read the product's scope |
| Replace `DEFAULT_APP` and `gentlemans-stack-multiarch` | `defaultApp` and `dockerBuilder` in `gentlemans-stack.config.json` |
| Replace `com.gentlemansstack` | `orgId` in the same file, or `--orgId`; no stack default outside the stack |
| Replace `x-gentlemans-stack-response` | Nothing: it is an internal OpenAPI marker in `contract-kit`, the same for everyone |
| Exclude `brand-favicon.g.ts` | The `favicon` option of `server-setup` |

1. Run the one-liner in Getting started. A project that already exists adds the packages instead
   ([using the packages](docs/using-the-packages.md)).
2. Take later releases with `pnpm exec stack-scripts update` ([upgrading](docs/upgrading.md)). `sync-from-stack` is for projects
   that already sync.
3. Rebrand the web and Flutter themes in `ui-libs/design-tokens/src/tokens.json`, then `pnpm nx run design-tokens:generate`.
   Replace the logo by redrawing `docs/brand/mark.svg`, then `pnpm brand` ([brand and logo](docs/brand.md)).
4. Generate your own packages with `pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run` (model, contract, domain,
   deployable-service, deployable-web-app, mcp-server, mobile-app, docs-site). Diff against the Todo chain instead of copying it.
5. Replace the contact in [SECURITY.md](SECURITY.md).

A `create-` CLI that wraps the one-liner is on the [backlog](docs/backlog.md).

## How the code is layered

Dependencies point down only. Each layer has one job, so a change touches few files and an AI assistant needs little context.

```
apps/ and services/   composition roots: wire config, connectors, contracts and domains together
contracts/ domains/   public service APIs (oRPC) and Mongoose repositories
libs/ connectors/     foundation (auth, cache, server setup, observability) and isolated infrastructure adapters
models/               portable Zod schemas shared by browser, server and mobile
```

Add an endpoint by going up the layers once; the recipe is in [docs/adding-an-endpoint.md](docs/adding-an-endpoint.md).

## Working with AI tools

Point Claude Code, Codex, Cursor or Copilot at [AGENTS.md](AGENTS.md): it holds the commands, rules and recipes
(`CLAUDE.md` imports it and adds the Claude Code specifics). Recurring tasks have skills in `.claude/skills` (endpoint,
form, repository tests, Flutter page and more), and [docs/README.md](docs/README.md) says which doc answers which question.

### Agent tooling (installed once per machine)

Only tooling every repo needs is global. The repo's tracked `.claude/settings.json` holds only project hooks (format on
edit, Nx daemon sandbox rules), and its tracked `.mcp.json` adds `fallow`, `chrome-devtools` and `shadcn` through
`npx -y <pkg>@latest` (Claude asks once per machine before starting them).

- MCP servers in `~/.claude.json`: `context7`
- Plugin `context-mode@context-mode`, plus the `trail` hooks in `~/.claude/settings.json`
- `CONTEXT7_API_KEY` exported from `~/.zshenv` (the desktop app never reads `~/.zshrc`); never write the key into a repo file
- Generic skills, rules and agents from [agentry-labs](https://github.com/ersanyamarya/agentry-labs):
  `scripts/install.sh --global --bundle global`, and `--bundle flutter`, `--bundle mongodb` or `--bundle web` where they apply
  (add `--source <path to a local checkout>` to avoid cloning)
- Skills tied to this stack's layers and generators (`api-endpoints`, `service-handler-tests`, ...) live in this
  repo's `.claude/skills` and are copied into projects built from it

The `apply-global` script in agentry-labs previews the changes to your global settings and MCP servers before
writing them. A repo-level `.mcp.json` is only for servers that belong to that project, and holds no secrets: use
`${VAR}` expansion or let the server read the project's `.env`.

## Commands

```bash
pnpm install                                                  # install deps (pnpm + catalog: versions)
pnpm infra:up                                                 # start local MongoDB, Redis, Mailpit, the Collector and Grafana (LOCAL_INFRA)
pnpm infra:down                                               # stop them
pnpm nx serve <project>                                       # run a service/app
pnpm typecheck                                                # typecheck every project in parallel
pnpm nx test <project>                                        # run a project's Vitest suite
pnpm exec playwright install chromium                         # once per machine, for the e2e target
pnpm nx run todo-ui:e2e                                       # Playwright e2e (needs Mongo, Redis, E2E_PASSWORD; it starts iam-service, todo-service and todo-ui); CI runs it on every pull request
node scripts/checks/check-bundle-size.mjs todo-ui                    # gzip size of the built todo-ui against its budget (after pnpm nx build todo-ui)
pnpm nx build <project>                                       # build a service/app
pnpm nx docker:build <service>                                # build the container image
pnpm nx docker:run <service>                                  # run it locally (reads root .env)
pnpm nx g @gentlemans-stack/nx-plugin:connector <name>        # new isolated connector package
pnpm nx g @gentlemans-stack/nx-plugin:model <name>            # new portable Zod model package
pnpm nx g @gentlemans-stack/nx-plugin:contract <name>         # new oRPC service contract package
pnpm nx g @gentlemans-stack/nx-plugin:domain <name>            # new Mongoose domain package
pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --contracts=<c> --domains=<d>
pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --auth=iam  # callers resolved through iam-service sessions (default dev)
pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --platform=gcp --deploy=cloud-run  # + auth-firebase dep, cloud-run.config.sh, `nx deploy`
pnpm nx g @gentlemans-stack/nx-plugin:deployable-web-app <name> --design-system
pnpm nx g @gentlemans-stack/nx-plugin:mcp-server <name> --contractsPackage=<pkg> --accessPolicyImport=<pkg> --tokenPrefixImport=<pkg> --envPrefix=<PREFIX>  # stdio MCP server from an oRPC contract
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app <name>      # new Flutter app themed from ui-libs/design-tokens
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app-rename <name> --newName=<n> --orgId=<org>  # rename app / bundle id everywhere
pnpm nx run design-tokens:generate                            # regenerate web CSS + Flutter theme from tokens.json
pnpm nx run <mobile-app>:analyze|test|run                      # Flutter tasks run through Nx too
pnpm sync:deploy-deps <project> [--check]                     # sync bundle-retained deps for a service
pnpm check:iam-boundary                                       # fail if code outside iam-service reads Better Auth's collections
pnpm check:layers                                             # fail if an import breaks the layer rules in .fallowrc.json
pnpm check:mutations [package folder]                         # break the changed lines and fail if too few breaks are noticed by a test
pnpm review:focus                                             # what a reviewer should read first in your changes
pnpm eval:skills --tag <skill>                                # test an AI skill with real model calls (needs Claude Code 2.1.269 or later)
pnpm docs:scripts                                             # rebuild docs/scripts.md from the header comment of each script (pnpm check:scripts-doc checks it)
node scripts/project/sync-from-stack.mjs [--check|--dry-run]          # deprecated from 1.3.0; in a project: copy kit paths from the stack (stack-sync.json)
node scripts/checks/docs-lint.mjs                                    # check doc headings, relative links and pnpm/node commands (template: docs/DOC_TEMPLATE.md)
pnpm check                                                    # Biome (ultracite) lint/format check
pnpm fix                                                      # apply lint/format fixes
pnpm clean                                                    # reset Nx cache + build/output dirs
pnpm verify                                                   # typecheck + check + IAM boundary + layers + scripts page + build + deploy-dep check
```

Formatting runs automatically on commit via a `lefthook` pre-commit hook on the staged files, which also runs `docs-lint` on
staged markdown, `scripts-doc` on staged scripts and `actionlint` on staged workflows. A pre-push hook checks any `v*` tag you push, runs `pnpm verify` and tests the projects your push affects, before anything leaves your machine.

## Project layout

```
LOCAL_INFRA/        Docker Compose for local MongoDB, Mongo Express, Redis, RedisInsight, Mailpit, an OpenTelemetry Collector and Grafana (pnpm infra:up)
models/             Browser-safe runtime schemas and inferred types: todo, workspace, audit, app-error
contracts/          Public oRPC service APIs consumed by services and clients: todo, workspace
libs/               Foundation packages: configuration, cache, contract-kit, app-errors, request-logger, test-support,
                     server-setup (transport), auth, email, rate-limit, idempotency, observability
connectors/         Isolated infrastructure adapters plus the shared connector-factory contract (MongoDB, Redis, SMTP)
domains/            Mongoose schemas and repositories, reusable by any service: todo, workspace, audit
platforms/gcp/auth-firebase  Firebase AuthProvider (firebase-admin or JWKS); core never imports platforms/
platforms/gcp/cloud-run  Bash deploy/cleanup scripts for Cloud Run and Artifact Registry, published as bins
tools/biome-config   the shared Biome settings, published as @gentlemans-stack/biome-config
tools/stack-scripts  publishes the Docker, Flutter, release and check scripts as `stack-scripts <command>`
gentlemans-stack.config.json  this project's names for those scripts: default app, Docker builder, org ID
ui-libs/design-tokens  tokens.json: single source for the web theme and every Flutter app's theme
ui-libs/design-system  shadcn/ui components + Tailwind v4 theme (tokens.css is generated), source-only like libs/*; `pnpm nx run design-system:storybook` shows them; the `data-table` subpath adds TanStack Table (`DataTable`) and the `form` subpath adds the schema-driven form builder
services/todo-service  Composition root: config + connectors + server-setup + auth + todo-contracts + todo-domain
services/iam-service  Identity: Better Auth (cookie sessions, admin + bearer) mounted at /api/auth, plus workspaces, members, invitations and the audit feed (workspace-contracts); todo-ui signs in against it
apps/todo-ui         TanStack Start app consuming the contracts via @orpc/tanstack-query
apps/todo-mobile     Flutter app themed from design-tokens: sign-in, workspaces and todos that work offline
apps/email-templates React Email authoring/preview workspace (welcome/notification examples)
tools/nx-plugin      Generators: connector, model, contract, domain, deployable-service, deployable-web-app, mcp-server, mobile-app, docs-site
tools/brand-assets Store screenshots, icons and website images rendered from HTML (Playwright + sharp)
docs/               Architecture, guides, principles, stack, learnings, backlog, design tokens and Flutter targets (map: docs/README.md)
scripts/             Node (.mjs) scripts in folders: release/ (version bump, release plan), checks/ (docs lint, IAM boundary, bundle size,
                     built links), docker/ (build, run, dependency sync), project/ (init, kit sync into projects), flutter/ (device and
                     release builds), agent-hooks/ and lib/ (shared helpers)
```

## Deployment

Services build to a single bundled CommonJS file plus a pruned lockfile and are packaged as
plain Docker images, with `docker:build`/`docker:run` only, no registry push and no assumed cloud
host (see [docs/stack-operations.md](docs/stack-operations.md#no-cloud-provider-in-the-core)). Before a service's
first Docker build, run `pnpm sync:deploy-deps <project> --check` to confirm its `package.json`
declares every package its bundle retains; this also runs automatically as part of that
service's `sync-deploy-deps` Nx target and `pnpm verify`.

To run on Google Cloud Run, [platforms/gcp/cloud-run](platforms/gcp/cloud-run/README.md) has the registry push, deploy and
cleanup scripts (all with `--dry-run`); they reuse the `docker:build` target and nothing in the core depends on them.

## More

[docs/README.md](docs/README.md) maps every document. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).
