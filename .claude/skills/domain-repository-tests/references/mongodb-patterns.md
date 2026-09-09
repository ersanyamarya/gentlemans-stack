# MongoDB Repository Integration Patterns

Adapted from `domains/todo-domain/src/todo.repository.spec.ts` — read that file for the full, current version.

## Standard Suite Lifecycle

```typescript
import { isAppError } from "@gentlemans-stack/app-errors";
import { MongoMemoryServer } from "mongodb-memory-server";
import { type Connection, createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createTodoDomainRepository } from "./todo.repository";
import { getTodoModel } from "./todo.schema";

describe("createTodoDomainRepository", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryServer;

	const initializationLogger = { info: vi.fn() } as unknown as Parameters<typeof createTodoDomainRepository>[1];

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
		connection = await createConnection(mongoServer.getUri(), { dbName: `todo-domain-${process.pid}` }).asPromise();
		await getTodoModel(connection).init();
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
		vi.clearAllMocks();
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	it("creates and lists todos ordered by creation time", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const first = await repository.create("Write plan");
		const second = await repository.create("Ship it");

		expect(first).toMatchObject({ done: false, title: "Write plan" });
		expect(await repository.list()).toEqual([first, second]);
	});

	it("throws RESOURCE_NOT_FOUND when completing a missing todo", async () => {
		const repository = createTodoDomainRepository(connection, initializationLogger);

		const attempt = repository.complete(new Types.ObjectId().toString());

		await expect(attempt).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "RESOURCE_NOT_FOUND");
	});
});
```

## Idempotent Model Registration

```typescript
it("initializes an idempotent model", () => {
	const model = getTodoModel(connection);
	createTodoDomainRepository(connection, initializationLogger);

	expect(getTodoModel(connection)).toBe(model);
	expect(initializationLogger.info).toHaveBeenCalledWith({ message: "Initializing Todo Domain Repository" });
});
```

## Transactions and Change Streams

Use `MongoMemoryReplSet` only when the behavior genuinely needs replica-set semantics (not needed for a simple single-document-per-write domain like Todo):

```typescript
const replSet = await MongoMemoryReplSet.create({
	replSet: { storageEngine: "wiredTiger" },
});
```

Connect with `replSet.getUri()`, then close the connection before `replSet.stop()`.

## Population

Mongoose resolves `ref` names through models registered on the same connection. Explicitly call every required `getXModel(connection)` before testing `.populate()`. A missing model registration is a composition defect, not a reason to mock population. (Todo's own schema has no refs; this applies to a future domain that references another domain's model.)

## Test Matrix

| Repository concern         | Representative assertion                                          |
| ----------------------------- | --------------------------------------------------------------------- |
| Create                        | Returned entity matches input plus generated `id`/`createdAt`/default `done` |
| Read/list                     | Returned entities match persisted values and defaults, ordered as documented (Todo: `sort({ createdAt: 1 })`) |
| Complete/update               | Only the targeted document changes; returns the updated entity        |
| Delete                        | Returns the deleted entity; a subsequent `list()` no longer includes it |
| Not-found                     | Throws `AppError` with the documented code (`RESOURCE_NOT_FOUND`) and metadata (`{ resource: "todo" }`) |
| Schema validation             | Invalid persisted shape rejects with the expected Mongoose error      |
| Unique/index behavior         | Duplicate write fails after indexes are initialized                   |
| Populate                      | Referenced entity resolves using models on the same connection        |
| Transaction                   | Commit persists all writes; abort persists none                       |

## Avoid

- Mocking `Model`, `Query`, `.exec()`, or chain methods.
- Calling a handler to reach the repository.
- Sharing documents between tests.
- Leaving connections or memory-server processes open.
- Using arbitrary strings where a Mongo ObjectId is required (use `new Types.ObjectId()` / `.toString()`).
- Calling a repository test a unit test.
