---
name: domain-repository-tests
description: "Write, audit, debug, or improve Vitest integration tests for this repo's Mongoose domain repositories using mongodb-memory-server. Use when testing repository CRUD, schemas, queries, indexes, population, or serialization under domains/*; not for mocked handler tests."
argument-hint: "Describe the domain repository behavior or integration suite"
---

# Domain Repository Tests

> Examples use the Todo resource from the gentlemans-stack template (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`, `services/todo-service`). If this repo has no Todo, use the reference resource its CLAUDE.md names, or the closest existing resource in the same layer, and keep the same pattern.

Test persistence behavior through the real repository and Mongoose model against an isolated ephemeral MongoDB. These are integration tests, never unit tests. `domains/todo-domain/src/todo.repository.spec.ts` is the concrete, up-to-date reference for every pattern below.

## Boundary Rule

Use this skill only when the subject owns MongoDB behavior: a `domains/*` repository, Mongoose schema, query, index, population path, or serialization boundary.

- Use the real `createXDomainRepository(connection, logger)` factory — see `createTodoDomainRepository`.
- Use `mongodb-memory-server`; never mock Mongoose in a repository integration test.
- Do not invoke service handlers, oRPC contracts, Hono, or composition roots.
- Use `service-handler-tests` when the subject is a handler; inject a repository double there instead.
- A memory server is managed infrastructure, not a repository mock.

## Required Inspection

Before changing tests, inspect:

- The repository factory and every public method under test (`domains/todo-domain/src/todo.repository.ts`: `list`, `create`, `complete`, `delete`).
- Its Mongoose schema, indexes, and hooks (`domains/todo-domain/src/todo.schema.ts`).
- The portable model schema and corresponding contract inputs/outputs (`models/todo-model` and `contracts/todo-contracts`).
- The domain package `package.json`, `tsconfig*`, Vitest config, Nx targets, existing specs.
- Referenced models that must be registered on the same connection for `.populate()`, if the schema has refs (Todo's schema doesn't, but a future domain might).

Repair the smallest discovery, TypeScript, or dependency blocker. Add packages with pnpm workspace/catalog commands; do not hand-edit versions or tsconfig paths.

## Reusable Test Support

- Before adding a shared fixture or helper, check `@gentlemans-stack/test-support` and reuse an existing utility when possible (e.g. a logger double via `createRequestLoggerDouble`, though `todo.repository.spec.ts` uses a minimal inline `{ info: vi.fn() }` since the repository's initialization logger only needs `.info`).
- Put reusable, domain-agnostic test doubles and fixtures in `@gentlemans-stack/test-support`; keep repository-specific entities, builders, model registration, and persistence setup in the owning domain suite.
- Do not move MongoDB lifecycle or domain behavior into shared support merely to reduce local setup.

## Workflow

1. List persistence behaviors: successful writes/reads, query filters, not-found results (throwing `AppError("RESOURCE_NOT_FOUND", ...)`), schema defaults, and any duplicate/index failures.
2. Re-check current `mongodb-memory-server`, Mongoose, Node, and TypeScript compatibility before installing or upgrading.
3. Start one `MongoMemoryServer` per suite in `beforeAll` and create one dedicated Mongoose connection with a unique database name (e.g. `` `todo-domain-${process.pid}` ``), matching `todo.repository.spec.ts`.
4. Register every model needed by the repository (and any populate paths) on that connection — `getTodoModel(connection)` before `createTodoDomainRepository(connection, logger)`.
5. Create the real repository with a structural request-logger double (an object satisfying the parameter's shape, e.g. `{ info: vi.fn() } as unknown as Parameters<typeof createTodoDomainRepository>[1]`).
6. Reset database state in `afterEach` by deleting every collection's documents (`Promise.all(Object.values(connection.collections).map((c) => c.deleteMany({})))`) and clearing mocks; tests must not depend on execution order.
7. Close the Mongoose connection before stopping the memory server in `afterAll`.
8. Use `MongoMemoryReplSet` with `wiredTiger` only when transactions or change streams require it — not needed for a simple CRUD domain like Todo.
9. Run the narrow Nx test target, domain typecheck, lint/format, and coverage.

See [MongoDB patterns](./references/mongodb-patterns.md).

## Assertions

Assert observable repository contracts rather than Mongoose internals:

- Returned entities match the portable model (`Todo`: string `id`, ISO-string `createdAt`, `title`, `done`), not the raw Mongoose document.
- Returned values parse with the owning model schema; native `ObjectId` and `Date` values do not cross the repository boundary.
- Actual persisted state through a public repository read (e.g. `repository.list()` after `repository.create(...)`), not a bypassing model query.
- Defaults (`done: false`) and timestamps owned by the schema.
- Exact application errors for documented failures — e.g. `isAppError(error) && error.code === "RESOURCE_NOT_FOUND"` when completing/deleting a missing todo (`todo.repository.spec.ts`'s two `"throws RESOURCE_NOT_FOUND when ..."` cases).
- Idempotent model initialization: calling `getTodoModel(connection)` and `createTodoDomainRepository(connection, logger)` again returns the same compiled model rather than re-registering it (see the `"initializes an idempotent model"` test).

Do not test handler-level auth/role decisions here. Do not duplicate contract-level Zod validation tests unless the Mongoose schema independently guarantees the same invariant.

## Lifecycle and Reliability

- Never connect to development or production MongoDB.
- Never start one server per test.
- Increase hook timeout for first binary download (`todo.repository.spec.ts` uses `60_000` ms on `beforeAll`/`afterAll`); do not mask startup failures with retries.
- Support `MONGOMS_DOWNLOAD_DIR`, `MONGOMS_VERSION`, and `MONGOMS_SYSTEM_BINARY` through the package defaults/environment rather than custom download code.
- Cache binaries in CI when download cost matters.
- Keep workers controlled if suites share limited binary or system resources.
- Prefer suite-local lifecycle until measured runtime justifies serializable URI sharing through Vitest `globalSetup`.

## Placement

Place repository integration specs in the owning domain package, mirroring source names — `domains/todo-domain/src/todo.repository.spec.ts` sits directly alongside `todo.repository.ts` (source-adjacent, not under a separate `__tests__/` directory, since that's how this domain's Vitest/spec tsconfig are configured). Follow whatever layout the target domain package's Vitest config actually discovers. Never place domain repository integration tests under a service merely because the service consumes that domain.

## Completion Criteria

- Real repository and schema behavior is exercised against ephemeral MongoDB.
- State is isolated and all connections/processes close reliably.
- Critical CRUD/query/not-found branches have meaningful assertions.
- The domain package test and typecheck targets pass through Nx.
- `pnpm check:mutations` lists no gap you can close with a test.
- Lint/format and focused coverage pass.
- The domain README (if any) reflects any repository method or signature changes.
