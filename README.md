# GentlemansStack

An opinionated Nx + pnpm monorepo boilerplate: contract-first Hono/oRPC services over MongoDB,
a TanStack Start frontend, and Nx generators that scaffold new packages consistently. No product
code ships in this repo — `models/todo-model` → `contracts/todo-contracts` →
`domains/todo-domain` → `services/todo-service` → `apps/todo-ui` is a worked example to generate
from and diff against.

See [docs/opinions.md](docs/opinions.md) for the reasoning behind every stack choice, and
[CLAUDE.md](CLAUDE.md) for the architecture and conventions AI agents (and humans) should follow.

## Requirements

- Node.js (no `engines` field pinned; `@types/node` targets v26)
- pnpm, enabled via corepack
- A MongoDB instance (local or Atlas) to run `todo-service` — `docker compose up -d` in
  [LOCAL_INFRA](LOCAL_INFRA) starts one, plus a Mongo Express UI

## Getting started

```bash
pnpm install
```

Add these to a `.env` at the repo root to run `todo-service`:

```bash
TODO_SERVICE_MONGO_URI=mongodb://todo_service:todo_service_local_dev@localhost:27017/todo_service
TODO_SERVICE_API_ADDRESS=http://localhost:3000
TODO_SERVICE_API_HOST=0.0.0.0   # optional, default 0.0.0.0
TODO_SERVICE_API_PORT=3000      # optional, default 3000
LOG_LEVEL=info                  # error | warn | info | debug
NODE_ENV=development            # development | production | test
```

Then run the service and the UI:

```bash
pnpm nx serve todo-service
pnpm nx dev todo-ui   # VITE_TODO_SERVICE_URL defaults to http://localhost:3000
```

| Route           | Description                                        |
| --------------- | --------------------------------------------------- |
| `/`             | Health check — service name, version, Mongo status  |
| `/docs`         | Interactive API reference (Scalar)                  |
| `/openapi.json` | Generated OpenAPI 3.1 spec                          |
| `/api/*`        | REST-style endpoints                                |
| `/rpc/*`        | oRPC endpoints for typed TypeScript clients          |

`list` is open; `create`/`complete`/`delete` require a bearer token via `todo-service`'s
`DevAuthProvider` (permissive by default — see [services/todo-service/README.md](services/todo-service/README.md)
for swapping in `JwtAuthProvider`).

## Commands

```bash
pnpm install                                                  # install deps (pnpm + catalog: versions)
pnpm infra:up                                                 # start local MongoDB + Mongo Express (LOCAL_INFRA)
pnpm infra:down                                               # stop them
pnpm nx serve <project>                                       # run a service/app
pnpm typecheck                                                # typecheck every project in parallel
pnpm nx test <project>                                        # run a project's Vitest suite
pnpm nx build <project>                                       # build a service/app
pnpm nx docker:build <service>                                # build the container image
pnpm nx docker:run <service>                                  # run it locally (reads root .env)
pnpm nx g @gentlemans-stack/nx-plugin:connector <name>        # new isolated connector package
pnpm nx g @gentlemans-stack/nx-plugin:model <name>            # new portable Zod model package
pnpm nx g @gentlemans-stack/nx-plugin:contract <name>         # new oRPC service contract package
pnpm nx g @gentlemans-stack/nx-plugin:domain <name>            # new Mongoose domain package
pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --contracts=<c> --domains=<d>
pnpm nx g @gentlemans-stack/nx-plugin:deployable-web-app <name> --design-system
pnpm sync:deploy-deps <project> [--check]                     # sync bundle-retained deps for a service
pnpm check                                                    # Biome (ultracite) lint/format check
pnpm fix                                                      # apply lint/format fixes
pnpm clean                                                    # reset Nx cache + build/output dirs
pnpm verify                                                   # typecheck + check + build + deploy-dep check
```

Formatting runs automatically on commit via a `lefthook` pre-commit hook.

## Project layout

```
models/             Browser-safe runtime schemas and inferred types shared across layers
contracts/          Concrete public oRPC service APIs consumed by services and clients
libs/               Foundation packages: configuration, cache, contract-kit, app-errors,
                     request-logger, test-support, server-setup (transport), auth, email
connectors/         Isolated infrastructure adapters plus the shared connector-factory contract
ui-libs/design-system  shadcn/ui components + Tailwind v4 theme, source-only like libs/*
domains/todo-domain  Mongoose schema + repository for the Todo example — reusable by any service
services/todo-service  Composition root: config + connectors + server-setup + auth + todo-contracts
                     + todo-domain
apps/todo-ui         TanStack Start app consuming todo-contracts via @orpc/tanstack-query
apps/email-templates React Email authoring/preview workspace (welcome/notification examples)
tools/nx-plugin      Generators: connector, model, contract, domain, deployable-service, deployable-web-app
scripts/             Node (.mjs) scripts backing Docker build/run and dependency-sync checks
```

Each layer's responsibilities and the endpoint-adding recipe are in [CLAUDE.md](CLAUDE.md).

## Deployment

Services build to a single bundled CommonJS file plus a pruned lockfile and are packaged as
plain Docker images — `docker:build`/`docker:run` only, no registry push and no assumed cloud
host (see [docs/opinions.md](docs/opinions.md#no-cloud-provider-anywhere)). Before a service's
first Docker build, run `pnpm sync:deploy-deps <project> --check` to confirm its `package.json`
declares every package its bundle retains; this also runs automatically as part of that
service's `sync-deploy-deps` Nx target and `pnpm verify`.
