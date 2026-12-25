---
name: domain-repository-tests
description: "Write, audit, debug, or improve Vitest integration tests for this repo's Mongoose domain repositories using mongodb-memory-server. Use when testing repository CRUD, schemas, queries, indexes, population, or serialization under domains/*; not for mocked handler tests."
argument-hint: "Describe the domain repository behavior or integration suite"
---

# Domain Repository Tests

Integration tests of the real repository and Mongoose model against `mongodb-memory-server`, never unit tests with a mocked
`Model`. Copy `domains/workspace-domain/src/workspace.repository.spec.ts`. Handler tests, which take a repository double,
belong to `service-handler-tests`.

## What the reference does, and why

- One server per suite in `beforeAll`, one connection with its own `dbName`, `60_000` ms hook timeout for the first binary
  download. Close the connection before stopping the server.
- `MongoMemoryReplSet` only for transactions or change streams; the workspace audit hook runs in a transaction, which a
  standalone server refuses.
- Call every `getXModel(connection)` the code needs, including `.populate()` refs, and `init()` the models whose indexes the
  test relies on.
- `afterEach` empties every collection and clears mocks.
- The logger is a structural double (`{ info: vi.fn() }`, cast to the factory's parameter type).
- Specs sit beside the source (`src/*.repository.spec.ts`), where the package's Vitest and spec tsconfig look.

## What to assert

- Results parse with the model schema: string `id`, ISO dates, no `ObjectId` or `Date` across the boundary.
- Persisted state through a public repository read, not a model query.
- Each documented failure exactly: `isAppError(error) && error.code === "RESOURCE_NOT_FOUND"`, or the returned status.
- Schema defaults, index and duplicate behavior, and that `getXModel` is idempotent.
- No auth, role or contract validation: those are the handler's.

Binaries are configured with `MONGOMS_DOWNLOAD_DIR`, `MONGOMS_VERSION` and `MONGOMS_SYSTEM_BINARY`, not custom code. Finish
with the domain's `test` and `typecheck` targets, `pnpm check:mutations`, and its README if a method changed.
