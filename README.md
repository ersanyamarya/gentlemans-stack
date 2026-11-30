# GentlemansStack

An opinionated Nx + pnpm monorepo boilerplate: contract-first Hono/oRPC services over MongoDB,
a TanStack Start frontend, and Nx generators that scaffold new packages consistently. No product
code ships in this repo — `models/todo-model` → `contracts/todo-contracts` →
`domains/todo-domain` → `services/todo-service` → `apps/todo-ui` is a worked example to generate
from and diff against.

See [docs/opinions.md](docs/opinions.md) for the reasoning behind every stack choice, and
[AGENTS.md](AGENTS.md) for the architecture and conventions AI agents (and humans) should follow.

## Requirements

- Node.js 26 (the Docker images use `node:26-alpine`; no `engines` field is pinned and `@types/node` targets v26)
- pnpm (the Docker images install 12.23.0 with npm, because Node 26 no longer ships corepack; install it with Homebrew, mise or npm)
- Flutter SDK (only for `apps/todo-mobile` and other mobile apps; `flutter` and `dart` on PATH)
- A MongoDB instance (local or Atlas) to run `todo-service` — `docker compose up -d` in
  [LOCAL_INFRA](LOCAL_INFRA) starts one, plus a Mongo Express UI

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

## Starting a product

1. Clone this repo (or use it as a template), then follow Getting started below.
2. Keep the `@gentlemans-stack/*` scope. Shared code reaches a product through `node scripts/sync-from-stack.mjs --check`
   and the same command without `--check`; renaming the scope would cut that link.
3. Generate your own packages with `pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run` (model, contract, domain,
   deployable-service, deployable-web-app, mobile-app). Diff against the Todo chain instead of copying it.
4. Point your AI tool at [AGENTS.md](AGENTS.md); [docs/README.md](docs/README.md) maps every document.
5. Replace the contact in [SECURITY.md](SECURITY.md).

A `gentlemans-stack` CLI that wraps these steps is on the [backlog](docs/backlog.md).

## Getting started

```bash
pnpm install
```

Create the root development environment file:

```bash
cp .env.example .env
```

The template connects `todo-service` to the local infrastructure defaults and documents optional
UI and Docker overrides. Adjust the values when using a different MongoDB instance or public API
address. The `# IAM service` block configures `iam-service` (variables listed in
[services/iam-service/README.md](services/iam-service/README.md#configuration)). `E2E_PASSWORD` (at least 8
characters, never committed) is the password the `todo-ui:e2e` Playwright run gives the throwaway users it signs up. The
e2e target runs locally only (there is no CI pipeline); see [apps/todo-ui/README.md](apps/todo-ui/README.md#testing).

Then run the service and the UI:

```bash
pnpm nx serve todo-service
pnpm nx serve iam-service   # sign-in for todo-ui (http://localhost:33001/docs); set IAM_SERVICE_AUTH_SECRET in .env
pnpm nx dev todo-ui   # VITE_TODO_SERVICE_URL defaults to http://localhost:33002, VITE_IAM_SERVICE_URL to http://localhost:33001
```

| Route           | Description                                        |
| --------------- | --------------------------------------------------- |
| `/`             | Health check — service name, version, Mongo status  |
| `/docs`         | Interactive API reference (Scalar)                  |
| `/openapi.json` | Generated OpenAPI 3.1 spec                          |

### Observability

`pnpm infra:up` also starts an OpenTelemetry Collector (OTLP on `localhost:4318`) and Grafana on `http://localhost:9300`
(`admin` / `admin`). Services send traces, metrics and logs to the Collector with no setup; open Grafana, Explore, and pick
Tempo (traces), Loki (logs) or Prometheus (metrics). A click in todo-ui shows up as one trace from the browser through the
service into Mongo. Optional env vars: `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SDK_DISABLED=true` (off) and, for todo-ui,
`VITE_OTEL_COLLECTOR_URL`. See [libs/observability](libs/observability/README.md) and [LOCAL_INFRA](LOCAL_INFRA/README.md).
| `/api/*`        | REST-style endpoints                                |
| `/rpc/*`        | oRPC endpoints for typed TypeScript clients          |

`list` is open; `create`/`complete`/`delete` require a bearer token via `todo-service`'s
`DevAuthProvider` (permissive by default — see [services/todo-service/README.md](services/todo-service/README.md)
for swapping in `JwtAuthProvider`).

## Commands

```bash
pnpm install                                                  # install deps (pnpm + catalog: versions)
pnpm infra:up                                                 # start local MongoDB, Redis, the OpenTelemetry Collector and Grafana (LOCAL_INFRA)
pnpm infra:down                                               # stop them
pnpm nx serve <project>                                       # run a service/app
pnpm typecheck                                                # typecheck every project in parallel
pnpm nx test <project>                                        # run a project's Vitest suite
pnpm exec playwright install chromium                         # once per machine, for the e2e target
pnpm nx run todo-ui:e2e                                       # Playwright e2e, local only (needs Mongo, iam-service, todo-ui, E2E_PASSWORD)
pnpm nx build <project>                                       # build a service/app
pnpm nx docker:build <service>                                # build the container image
pnpm nx docker:run <service>                                  # run it locally (reads root .env)
pnpm nx g @gentlemans-stack/nx-plugin:connector <name>        # new isolated connector package
pnpm nx g @gentlemans-stack/nx-plugin:model <name>            # new portable Zod model package
pnpm nx g @gentlemans-stack/nx-plugin:contract <name>         # new oRPC service contract package
pnpm nx g @gentlemans-stack/nx-plugin:domain <name>            # new Mongoose domain package
pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --contracts=<c> --domains=<d>
pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --platform=gcp --deploy=cloud-run  # + auth-firebase dep, cloud-run.config.sh, `nx deploy`
pnpm nx g @gentlemans-stack/nx-plugin:deployable-web-app <name> --design-system
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app <name>      # new Flutter app themed from ui-libs/design-tokens
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app-rename <name> --newName=<n> --orgId=<org>  # rename app / bundle id everywhere
pnpm nx run design-tokens:generate                            # regenerate web CSS + Flutter theme from tokens.json
pnpm nx run <mobile-app>:analyze|test|run                      # Flutter tasks run through Nx too
pnpm sync:deploy-deps <project> [--check]                     # sync bundle-retained deps for a service
node scripts/sync-from-stack.mjs [--check|--dry-run]          # in a project: copy kit paths from the stack (stack-sync.json)
node scripts/docs-lint.mjs                                    # check doc headings, relative links and pnpm/node commands (template: docs/DOC_TEMPLATE.md)
pnpm check                                                    # Biome (ultracite) lint/format check
pnpm fix                                                      # apply lint/format fixes
pnpm clean                                                    # reset Nx cache + build/output dirs
pnpm verify                                                   # typecheck + check + build + deploy-dep check
```

Formatting runs automatically on commit via a `lefthook` pre-commit hook.

## Project layout

```
LOCAL_INFRA/        Docker Compose for local MongoDB, Mongo Express, Redis, RedisInsight, an OpenTelemetry Collector and Grafana (pnpm infra:up)
models/             Browser-safe runtime schemas and inferred types shared across layers
contracts/          Concrete public oRPC service APIs consumed by services and clients
libs/               Foundation packages: configuration, cache, contract-kit, app-errors,
                     request-logger, test-support, server-setup (transport), auth, email, rate-limit
connectors/         Isolated infrastructure adapters plus the shared connector-factory contract
platforms/gcp/auth-firebase  Firebase AuthProvider (firebase-admin or JWKS); core never imports platforms/
platforms/gcp/cloud-run  Bash deploy/cleanup scripts for Cloud Run and Artifact Registry (not an Nx project)
ui-libs/design-tokens  tokens.json: single source for the web theme and every Flutter app's theme
ui-libs/design-system  shadcn/ui components + Tailwind v4 theme (tokens.css is generated), source-only like libs/*; `pnpm nx run design-system:storybook` shows them; the `data-table` subpath adds TanStack Table (`DataTable`) and the `form` subpath adds the TanStack Form field registry
domains/todo-domain  Mongoose schema + repository for the Todo example — reusable by any service
services/todo-service  Composition root: config + connectors + server-setup + auth + todo-contracts
                     + todo-domain
services/iam-service  Identity: Better Auth (cookie sessions, admin + bearer) mounted at /api/auth, plus workspaces, members and invitations (workspace-contracts); todo-ui signs in against it
apps/todo-ui         TanStack Start app consuming todo-contracts via @orpc/tanstack-query
apps/todo-mobile     Flutter app themed from design-tokens (shell + Design tokens screen)
apps/email-templates React Email authoring/preview workspace (welcome/notification examples)
tools/nx-plugin      Generators: connector, model, contract, domain, deployable-service, deployable-web-app, mobile-app
tools/image-gen-tools Store screenshots, icons and website images rendered from HTML (Playwright + sharp)
docs/               Stack opinions, learnings, backlog, design tokens and Flutter targets
scripts/             Node (.mjs) scripts: Docker build/run, dependency sync, version bump, kit sync into projects, docs lint,
                     scripts/flutter/ device and release builds
```

Each layer's responsibilities and the endpoint-adding recipe are in [AGENTS.md](AGENTS.md).

## Deployment

Services build to a single bundled CommonJS file plus a pruned lockfile and are packaged as
plain Docker images — `docker:build`/`docker:run` only, no registry push and no assumed cloud
host (see [docs/opinions.md](docs/opinions.md#no-cloud-provider-in-the-core)). Before a service's
first Docker build, run `pnpm sync:deploy-deps <project> --check` to confirm its `package.json`
declares every package its bundle retains; this also runs automatically as part of that
service's `sync-deploy-deps` Nx target and `pnpm verify`.

To run on Google Cloud Run, [platforms/gcp/cloud-run](platforms/gcp/cloud-run/README.md) has the registry push, deploy and
cleanup scripts (all with `--dry-run`); they reuse the `docker:build` target and nothing in the core depends on them.
