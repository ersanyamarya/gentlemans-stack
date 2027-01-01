import { createTodoDomainRepository, getTodoModel } from "@gentlemans-stack/todo-domain";
import { createWorkspaceDomainRepository, getWorkspaceModel } from "@gentlemans-stack/workspace-domain";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { createConnection, Types } from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createOrphanedTodoPurge } from "../src/lib/purge-orphaned-todos";

describe("createOrphanedTodoPurge", () => {
	let connection: Connection;
	let mongoServer: MongoMemoryServer;
	const logger = { info: vi.fn() } as unknown as Parameters<typeof createTodoDomainRepository>[1];
	const newId = () => new Types.ObjectId().toHexString();

	beforeAll(async () => {
		mongoServer = await MongoMemoryServer.create();
		connection = await createConnection(mongoServer.getUri(), { dbName: `todo-purge-${process.pid}` }).asPromise();
		await Promise.all([getTodoModel(connection).init(), getWorkspaceModel(connection).init()]);
	}, 60_000);

	afterEach(async () => {
		await Promise.all(Object.values(connection.collections).map((collection) => collection.deleteMany({})));
	});

	afterAll(async () => {
		await connection?.close();
		await mongoServer?.stop();
	});

	const setup = (findWorkspace?: (id: string) => Promise<unknown>) => {
		const todos = createTodoDomainRepository(connection, logger);
		const workspaces = createWorkspaceDomainRepository(connection, logger);
		return {
			addTodo: (workspaceId: string) => todos.create({ ownerId: "user-1", title: "Todo", workspaceId }),
			addWorkspace: async () => (await workspaces.create({ name: "Home", ownerId: "user-1" })).id,
			purge: createOrphanedTodoPurge({
				findWorkspace: findWorkspace ?? workspaces.findById,
				hasAnyWorkspace: async () => (await getWorkspaceModel(connection).exists({})) !== null,
				todos,
			}),
			total: () => getTodoModel(connection).countDocuments(),
			workspaces,
		};
	};

	it("only reports on a dry run", async () => {
		const { addTodo, addWorkspace, purge, total } = setup();
		await addTodo(await addWorkspace());
		const gone = newId();
		await addTodo(gone);
		await addTodo(gone);

		expect(await purge({ apply: false })).toEqual({ deleted: 0, orphans: [{ count: 2, workspaceId: gone }] });
		expect(await total()).toBe(3);
	});

	it("deletes a deleted workspace's todos only, and changes nothing the second time", async () => {
		const { addTodo, addWorkspace, purge, total, workspaces } = setup();
		const kept = await addWorkspace();
		const removed = await addWorkspace();
		await addTodo(kept);
		await addTodo(removed);
		await workspaces.delete(removed);

		expect(await purge({ apply: true })).toEqual({ deleted: 1, orphans: [{ count: 1, workspaceId: removed }] });
		expect(await purge({ apply: true })).toEqual({ deleted: 0, orphans: [] });
		expect(await total()).toBe(1);
	});

	it("does nothing without todos, even without workspaces", async () => {
		expect(await setup().purge({ apply: true })).toEqual({ deleted: 0, orphans: [] });
	});

	it("deletes nothing when there is no workspace at all", async () => {
		const { addTodo, purge, total } = setup();
		await addTodo(newId());

		await expect(purge({ apply: true })).rejects.toThrow("no workspace at all");
		expect(await total()).toBe(1);
	});

	it("deletes nothing when one workspace cannot be checked, after others were found gone", async () => {
		const first = `0${newId().slice(1)}`;
		const second = `f${newId().slice(1)}`;
		const { addTodo, addWorkspace, purge, total } = setup((id) =>
			id === second ? Promise.reject(new Error("unreachable")) : Promise.resolve(undefined)
		);
		await addWorkspace();
		await addTodo(first);
		await addTodo(second);

		await expect(purge({ apply: true })).rejects.toThrow("unreachable");
		expect(await total()).toBe(2);
	});

	it.each([
		["too short", "abc"],
		["longer than an id", `${"a".repeat(24)}0`],
		["prefixed", `x${"a".repeat(24)}`],
		["missing", undefined],
		["not a string", new Types.ObjectId()],
	])("deletes nothing when a todo's workspace id is %s", async (_, workspaceId) => {
		const { addWorkspace, purge, total } = setup();
		await addWorkspace();
		await getTodoModel(connection).collection.insertOne({ ownerId: "user-1", title: "Todo", workspaceId });

		await expect(purge({ apply: true })).rejects.toThrow("not one");
		expect(await total()).toBe(1);
	});
});
