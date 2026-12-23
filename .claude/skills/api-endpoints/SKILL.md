---
name: api-endpoints
description: "Add or modify API endpoints in this Nx/pnpm monorepo. Use when adding list/create/update/complete/delete-style procedures, Zod resource schemas, oRPC contracts, domain repository methods, service handler wiring, rate limits on an endpoint, or validating generated OpenAPI schemas with no inline/duplicate models."
argument-hint: "Describe the resource and endpoint(s), e.g. add a due-date field and an update endpoint to todos"
---

# API Endpoints

> Examples use the Todo resource from the gentlemans-stack template (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`, `services/todo-service`). If this repo has no Todo, use the reference resource its CLAUDE.md names, or the closest existing resource in the same layer, and keep the same pattern.

Use this skill when adding or modifying API endpoints in this Nx/pnpm monorepo. It encodes the workflow demonstrated by the Todo example (`models/todo-model` → `contracts/todo-contracts` → `domains/todo-domain` → `services/todo-service`): portable schema, contract, repository mapping, service composition, and OpenAPI verification.

## Architecture Map

Follow the repository's bottom-up dependency direction, using Todo as the concrete reference at every layer:

1. `models/<resource>-model/src/<resource>-model.ts` — browser-safe Zod schemas and inferred public types.
2. `models/app-error-model` and `libs/contract-kit` — public error definitions plus reusable oRPC/OpenAPI contract conventions.
3. `contracts/<resource>-contracts/src/<resource>.contract.ts` — concrete procedures that compose portable model and contract-kit schemas.
4. `domains/<resource>-domain/src/<resource>.schema.ts` — Mongoose model getter (`getTodoModel`) with persistence-native fields.
5. `domains/<resource>-domain/src/<resource>.repository.ts` — persistence methods as a factory-returned object (`createTodoDomainRepository(connection, logger) => ({ list, create, complete, delete })`).
6. `services/<name>-service/src/lib/create-app.ts` — composition root: builds the oRPC router from the contract, wires `libs/auth`'s `createAuthenticateMiddleware`/`requireRole` on the procedures that need it, and injects the domain repository.
7. `services/<name>-service/src/lib/openapi-schemas.ts` — merges `appErrorOpenApiCommonSchemas` from contract-kit into the service's OpenAPI document.
8. `services/<name>-service/src/main.ts` — process entry point: loads config, connects Mongo via `connectors/mongodb-connector`, constructs the domain repositories, calls `create<Name>ServiceApp(...)`, starts the Hono server.

## Core Rules

- A model package's Zod schema contains only portable resource fields. Operation-specific input belongs on each contract procedure.
- Public IDs are serialized strings (24-hex strings for Mongo-backed resources), and public dates are ISO datetime strings. Domains convert `ObjectId` and `Date` values explicitly.
- Domain repositories are factory functions, not classes: `createXDomainRepository(connection, logger) => ({ ...methods })`, matching `createTodoDomainRepository`.
- Give every reusable object/enum schema a stable `.meta({ id: "PascalName" })` — see `todoZodSchema`'s `.meta({ id: "Todo" })`. This is what keeps the generated OpenAPI document free of inline/duplicate definitions.
- If importing a sibling workspace package, add it with `pnpm add <pkg> --filter <consumer> --workspace` (see the `link-workspace-packages` skill); never hand-patch package links.
- Public error definitions live in `models/app-error-model`; `@gentlemans-stack/contract-kit/errors` owns reusable contract error sets and OpenAPI schemas. `libs/app-errors` is backend-only and must not be imported by contracts.
- Expected endpoint failures are thrown as `AppError` from the repository or handler layer (see `TodoDomainRepository.complete`/`delete` throwing `AppError("RESOURCE_NOT_FOUND", { resource: "todo" })`). Do not add handler-level `try/catch`-log-rethrow blocks for normal failures — the transport layer's error interceptor normalizes and logs once.
- Auth is per-procedure, not per-router: build a `publicImplementer` and a `protectedImplementer = publicImplementer.use(authenticate).use(requireRole(...roles))`, then assign each procedure to whichever implementer matches its access rule (see `createTodoServiceApp`: `list` stays on `publicImplementer`, `create`/`complete`/`delete` use `protectedImplementer`). Pass no roles to `requireRole()` to require authentication only.
- Rate limits are contract meta, not handler code: add `rateLimit: { rules: [{ by, limit, windowMs }] }` to the procedure `.meta(...)` and `rateLimitContractError` to its errors (see `create` in `todo.contract.ts`). `createClientIpRateLimitMiddleware` (`libs/server-setup/src/lib/client-ip-rate-limit.ts`) runs before authentication on every procedure and knows only `by: "ip"`; a rule with any other `by` throws. For a limit per user, add a second `createRateLimitMiddleware` after `authenticate` whose `resolveSubject` returns the principal's id for `user` and `undefined` for `ip`, pass `{ otherDimensions: ["user"] }` to the first, and test that the limit refuses a call. Hash personal data (emails) before it becomes a key; a store failure refuses the call by default; set `onStoreFailure: "open"` only where availability matters more than the limit.
- Keep object keys sorted alphabetically where practical; run the repo's formatter/linter (Biome/ultracite) on touched files.

## Endpoint Workflow

### 1. Inspect Current State

Read before editing:

- `models/<resource>-model/src/<resource>-model.ts`
- `contracts/<resource>-contracts/src/<resource>.contract.ts`
- `domains/<resource>-domain/src/<resource>.repository.ts` and `.schema.ts`
- `services/<name>-service/src/lib/create-app.ts` and `main.ts`
- `services/<name>-service/src/lib/openapi-schemas.ts` if adding/changing resource or request schemas
- `models/app-error-model` and `libs/contract-kit/src/errors.ts` if adding/changing public errors

If packages don't exist, use the `model`, `contract`, `domain`, and `deployable-service` generators rather than hand-scaffolding.

### 2. Update the Portable Model and Contract

In `models/<resource>-model`, update portable resource schemas. In `contracts/<resource>-contracts`:

- Keep stable `.meta({ id: "PascalName" })` names on reusable schemas.
- Give each procedure its own `.input(...)`/`.output(...)`; compose model schemas instead of duplicating them.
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

- Always merge `appErrorOpenApiCommonSchemas` from `@gentlemans-stack/contract-kit/errors`.
- Add any resource-specific reusable leaf schema here only if it would otherwise be inlined by the OpenAPI generator; `server-setup` itself never imports resource-specific registries.

### 6. Update Docs

Update docs when the change makes them stale: the domain package's README (repository method changes), the service's README (new routes/env vars), and root `CLAUDE.md` (architecture/convention changes).

## OpenAPI Compatibility

Quality criteria for the generated `/openapi.json`:

- No inline object or enum definitions outside top-level `components/schemas`.
- No duplicate shape fingerprints.
- Mongo-backed public IDs are flat strings with a 24-hex pattern.
- List responses return arrays matching runtime shape (e.g. `Todo[]`, not a single `Todo`).
- Error metadata schemas/component names come from `models/app-error-model` via contract-kit — never hand-add those components.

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
2. Wait until it's listening (default port 33002).
3. Fetch `http://localhost:33002/openapi.json` and save it to `tmp/openapi.json`.
4. Stop the service once the JSON file has been fetched.
5. Run the bundled checker.

```bash
mkdir -p tmp
curl --fail --silent --show-error http://localhost:33002/openapi.json --output tmp/openapi.json
python3 ${CLAUDE_SKILL_DIR}/scripts/check-openapi.py tmp/openapi.json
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
