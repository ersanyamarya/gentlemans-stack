---
name: api-endpoints
description: "Add or modify API endpoints in this Nx/pnpm monorepo. Use when adding list/create/update/complete/delete-style procedures, Zod resource schemas, oRPC contracts, domain repository methods, service handler wiring, or validating generated OpenAPI schemas with no inline/duplicate models."
argument-hint: "Describe the resource and endpoint(s), e.g. add a due-date field and an update endpoint to todos"
---

# API Endpoints

Use this skill when adding or modifying API endpoints in this Nx/pnpm monorepo. It encodes the workflow demonstrated end-to-end by the Todo example (`libs/todo-contracts` → `domains/todo-domain` → `services/todo-service`): Zod schema, contract, domain repository, service composition, OpenAPI verification.

## Architecture Map

Follow the repository's bottom-up dependency direction, using Todo as the concrete reference at every layer:

1. `libs/<resource>-contracts/src/<resource>.contract.ts` — the resource's Zod schema _and_ its oRPC contract live together in one file (see `libs/todo-contracts/src/todo.contract.ts`'s `todoZodSchema` + `todoContract`). There is no separate `global-types`-style resource-schema package in this repo — the contract package is the single source of truth for a resource's shape.
2. `libs/app-errors/src/app-errors/codes.ts`, `contract-errors.ts`, `openapi.ts` — the canonical application-error registry, derived oRPC contract error sets, and derived OpenAPI error metadata components.
3. `domains/<resource>-domain/src/<resource>.schema.ts` — Mongoose model getter (`getTodoModel`), mirroring the contract's Zod fields by hand.
4. `domains/<resource>-domain/src/<resource>.repository.ts` — persistence methods as a factory-returned object (`createTodoDomainRepository(connection, logger) => ({ list, create, complete, delete })`).
5. `services/<name>-service/src/lib/create-app.ts` — composition root: builds the oRPC router from the contract, wires `libs/auth`'s `createAuthenticateMiddleware`/`requireRole` on the procedures that need it, and injects the domain repository.
6. `services/<name>-service/src/lib/openapi-schemas.ts` — merges `appErrorOpenApiCommonSchemas` (and any resource-specific reusable schemas) into the service's OpenAPI document.
7. `services/<name>-service/src/main.ts` — process entry point: loads config, connects Mongo via `connectors/mongodb-connector`, constructs the domain repositories, calls `create<Name>ServiceApp(...)`, starts the Hono server.

## Core Rules

- A contract package's Zod schema contains only resource fields (see `todoZodSchema`: `id`, `title`, `done`, `createdAt`). Operation-specific input goes on the individual procedure's `.input(...)`, not folded into the resource schema.
- Use `mongoObjectIdSchema` (from `@gentlemans-stack/global-types/custom-schemas/mongodb`) for every Mongo id field or param — never a plain `z.string()`.
- Domain repositories are factory functions, not classes: `createXDomainRepository(connection, logger) => ({ ...methods })`, matching `createTodoDomainRepository`.
- Give every reusable object/enum schema a stable `.meta({ id: "PascalName" })` — see `todoZodSchema`'s `.meta({ id: "Todo" })`. This is what keeps the generated OpenAPI document free of inline/duplicate definitions.
- If importing a sibling workspace package, add it with `pnpm add <pkg> --filter <consumer> --workspace` (see the `link-workspace-packages` skill); never hand-patch package links.
- Application error definitions live in `libs/app-errors`. `appErrorCodes` owns each error's status, metadata schema, description, and OpenAPI component name; `defineContractErrors(...)` derives reusable contract error sets (`commonContractErrors`, `resourceNotFoundContractError`, or a new named set). Contracts import these from `@gentlemans-stack/app-errors`, never redefine them locally.
- Expected endpoint failures are thrown as `AppError` from the repository or handler layer (see `TodoDomainRepository.complete`/`delete` throwing `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })`). Do not add handler-level `try/catch`-log-rethrow blocks for normal failures — the transport layer's error interceptor normalizes and logs once.
- Auth is per-procedure, not per-router: build a `publicImplementer` and a `protectedImplementer = publicImplementer.use(authenticate).use(requireRole(...roles))`, then assign each procedure to whichever implementer matches its access rule (see `createTodoServiceApp`: `list` stays on `publicImplementer`, `create`/`complete`/`delete` use `protectedImplementer`). Pass no roles to `requireRole()` to require authentication only.
- Keep object keys sorted alphabetically where practical; run the repo's formatter/linter (Biome/ultracite) on touched files.

## Endpoint Workflow

### 1. Inspect Current State

Read before editing:

- `libs/<resource>-contracts/src/<resource>.contract.ts`
- `domains/<resource>-domain/src/<resource>.repository.ts` and `.schema.ts`
- `services/<name>-service/src/lib/create-app.ts` and `main.ts`
- `services/<name>-service/src/lib/openapi-schemas.ts` if adding/changing resource or request schemas
- `libs/app-errors/src/app-errors/codes.ts` and `openapi.ts` if adding/changing error metadata

If the resource/domain/service don't exist yet, prefer generating them with `@gentlemans-stack/nx-plugin`'s `contract`, `domain`, and `deployable-service` generators (see the `nx-workspace` skill) rather than hand-scaffolding — that's how `libs/todo-contracts`, `domains/todo-domain`, and `services/todo-service` themselves were produced.

### 2. Update the Contract's Zod Schema

In `libs/<resource>-contracts/src/<resource>.contract.ts`:

- Add/change fields directly on the resource schema (mirroring `todoZodSchema`), keeping `.meta({ id: "PascalName" })` stable.
- Give each procedure its own `.input(...)`/`.output(...)` — e.g. `create` takes `z.object({ title: z.string().min(1) })` and outputs the full resource schema; `complete`/`delete` take `z.object({ id: mongoObjectIdSchema })`.
- Build a `base` errors chain with `oc.errors(commonContractErrors)`, and a `withNotFound = base.errors(resourceNotFoundContractError)` for procedures that can 404 (see `todo.contract.ts`).
- Route metadata (`method`, `path`, `summary`, `description`) feeds the generated OpenAPI docs directly — write real descriptions.

### 3. Implement Repository Methods

In `domains/<resource>-domain/src/<resource>.repository.ts`:

- Keep the schema's persisted shape in `<resource>.schema.ts` (`getXModel(connection)`), and map documents to the domain type with a small `toX` helper, matching `toTodo`.
- Add async methods on the object the factory returns. Throw `AppError("RESOURCE_NOT_FOUND", { resource: "<resource>" })` when a mutation targets a missing document (see `complete`/`delete` in `todo.repository.ts`) — don't invent a new error code for "not found" if `RESOURCE_NOT_FOUND` already fits.
- `logger.info({ message: "Initializing <Resource> Domain Repository" })` once, at factory construction — not per call.

### 4. Wire the Service Composition Root

In `services/<name>-service/src/lib/create-app.ts`:

- Build `publicImplementer = implement(contract).$context<RequestContext>()`.
- Build `protectedImplementer = publicImplementer.use(authenticate).use(requireRole(...))` for procedures that need auth (an empty `requireRole()` call means "authenticated, any role").
- Assign each contract procedure to a handler on the router, calling straight into the injected domain repository — no extra service-layer indirection for a simple CRUD-style procedure (see `createTodoServiceApp`'s `router`).
- If a new domain repository dependency is needed, add it to the service's `domains` params type, construct it in `main.ts`, and pass it through — no generator re-run required for this (see Phase 5's plan notes on adding a domain to an already-generated service).

### 5. Register OpenAPI Schemas

In `services/<name>-service/src/lib/openapi-schemas.ts`:

- Always merge `appErrorOpenApiCommonSchemas` from `@gentlemans-stack/app-errors` (see `serviceOpenApiSchemas`).
- Add any resource-specific reusable leaf schema here only if it would otherwise be inlined by the OpenAPI generator; `server-setup` itself never imports resource-specific registries.

### 6. Update Docs

Update docs when the change makes them stale: the domain package's README (repository method changes), the service's README (new routes/env vars), and root `CLAUDE.md` (architecture/convention changes).

## OpenAPI Compatibility

Quality criteria for the generated `/openapi.json`:

- No inline object or enum definitions outside top-level `components/schemas`.
- No duplicate shape fingerprints.
- `MongoObjectId` is a flat string schema with a 24-hex pattern.
- List responses return arrays matching runtime shape (e.g. `Todo[]`, not a single `Todo`).
- Error metadata schemas/component names come from `libs/app-errors/src/app-errors/codes.ts` via `appErrorOpenApiCommonSchemas` — never hand-add those components.

## Verification

Run affected typechecks, not just the final service:

```bash
CI=1 NX_DAEMON=false NX_TUI=false pnpm nx run <resource>-contracts:typecheck --skip-nx-cache --outputStyle=stream
CI=1 NX_DAEMON=false NX_TUI=false pnpm nx run <resource>-domain:typecheck --skip-nx-cache --outputStyle=stream
CI=1 NX_DAEMON=false NX_TUI=false pnpm nx run <name>-service:typecheck --skip-nx-cache --outputStyle=stream
```

Run static checks on touched files, e.g. `pnpm exec ultracite check <touched files>` (or whatever linter this workspace has configured).

Generate `tmp/openapi.json` from the running service and run the bundled checker:

1. Start the service, e.g. `pnpm nx run todo-service:serve`.
2. Wait until it's listening (default port 3000).
3. Fetch `http://localhost:3000/openapi.json` and save it to `tmp/openapi.json`.
4. Stop the service once the JSON file has been fetched.
5. Run the bundled checker.

```bash
mkdir -p tmp
curl --fail --silent --show-error http://localhost:3000/openapi.json --output tmp/openapi.json
python3 ./.claude/skills/api-endpoints/scripts/check-openapi.py tmp/openapi.json
```

When using an agent terminal, run the serve command as a long-running background process, fetch the spec once available, then kill that process — don't leave the service running after verification unless the user explicitly wants it kept alive.

The checker must print:

```text
0 inline definitions
0 duplicate shapes
```

## Completion Checklist

- Contract Zod schema and per-procedure input/output shapes added/updated, with stable `.meta({ id })` values.
- Repository methods implemented and exported from the domain package's factory.
- Contract routes declare the correct error sets (`commonContractErrors`, plus `resourceNotFoundContractError` or a custom set where applicable).
- Service composition root assigns each procedure to the right implementer (`public` vs. `protected` via `requireRole`).
- Expected application failures use `AppError`; no handler-level duplicate error logging.
- New domain dependencies wired into the service's composition root and `main.ts`.
- Docs updated when repository methods, endpoints, or conventions changed.
- Typechecks pass for affected projects.
- Linter passes for touched files.
- OpenAPI checker reports zero inline definitions and zero duplicate shapes.
