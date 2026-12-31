import { AppError } from "@gentlemans-stack/app-errors";
import { createDevAuthProvider } from "@gentlemans-stack/auth";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryIdempotencyStore } from "@gentlemans-stack/idempotency/memory-idempotency-store";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createDependencyDouble } from "@gentlemans-stack/test-support";
import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";
import type { WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { MongoServerError } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { loadTodoServiceConfig } from "../src/lib/config";
import type { TodoServiceDomains } from "../src/lib/create-app";
import { createTodoServiceApp } from "../src/lib/create-app";

const authFailures = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock("@gentlemans-stack/observability", async (importOriginal) => ({
	...(await importOriginal<typeof import("@gentlemans-stack/observability")>()),
	createMetrics: () => ({ authFailures }),
}));

const TODO_ID = "507f1f77bcf86cd799439011";
const WORKSPACE_ID = "507f1f77bcf86cd799439022";
const OTHER_WORKSPACE_ID = "507f1f77bcf86cd799439033";
const ORIGIN = "http://localhost:4200";

const todoFixture = (overrides: Partial<{ done: boolean; ownerId: string; title: string; workspaceId: string }> = {}) => ({
	createdAt: "2026-09-15T10:30:00.000Z",
	done: false,
	id: TODO_ID,
	ownerId: "member-1",
	title: "Write plan",
	version: 0,
	workspaceId: WORKSPACE_ID,
	...overrides,
});

/** The dev provider trusts the bearer token as the caller's id, so a test picks its caller by token. */
const asUser = (userId: string) => ({ authorization: `Bearer ${userId}` });

const ROLES: Record<string, WorkspaceRole> = {
	[`admin-1:${WORKSPACE_ID}`]: "admin",
	[`member-1:${WORKSPACE_ID}`]: "member",
	[`member-2:${WORKSPACE_ID}`]: "member",
	[`owner-1:${WORKSPACE_ID}`]: "owner",
	[`viewer-1:${WORKSPACE_ID}`]: "viewer",
};

const authedPost = (body: string, userId = "member-1") =>
	new Request("http://localhost/api/", {
		body,
		headers: { ...asUser(userId), "content-type": "application/json" },
		method: "POST",
	});

const createBody = (title = "Write plan") => JSON.stringify({ title, workspaceId: WORKSPACE_ID });

const list = (userId?: string, workspaceId = WORKSPACE_ID) =>
	new Request(`http://localhost/api/?workspaceId=${workspaceId}`, { headers: userId ? asUser(userId) : {} });

const complete = (userId: string) =>
	new Request(`http://localhost/api/${TODO_ID}/complete`, {
		body: JSON.stringify({ workspaceId: WORKSPACE_ID }),
		headers: { ...asUser(userId), "content-type": "application/json" },
		method: "POST",
	});

const remove = (userId: string, workspaceId = WORKSPACE_ID) =>
	new Request(`http://localhost/api/${TODO_ID}`, {
		body: JSON.stringify({ workspaceId }),
		headers: { ...asUser(userId), "content-type": "application/json" },
		method: "DELETE",
	});

const INTERNAL_SERVICE_ERROR_BODY = {
	code: "INTERNAL_SERVICE_ERROR",
	data: {},
	defined: true,
	message: "An unexpected error occurred while processing the request.",
	status: 500,
};

const createTodoDouble = () =>
	createDependencyDouble<TodoDomainRepository>(["list", "create", "complete", "delete", "findById", "update"]);

const createAuditDouble = () => ({ record: vi.fn((event: object) => Promise.resolve(event)) });

const memoryStores = () => ({
	cache: createCacheStore(createMemoryCacheProvider()),
	idempotency: { store: createMemoryIdempotencyStore(), ttlMs: 30 * 86_400_000 } as Parameters<
		typeof createTodoServiceApp
	>[0]["idempotency"],
	rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
});

const createApp = (
	todo: ReturnType<typeof createTodoDouble> = createTodoDouble(),
	audit = createAuditDouble(),
	stores = memoryStores()
) =>
	createTodoServiceApp({
		authProvider: createDevAuthProvider({ roles: [] }),
		...stores,
		corsOrigins: [ORIGIN],
		domains: { audit, todo } as unknown as TodoServiceDomains,
		getHealthData: undefined,
		resolveRole: async ({ userId, workspaceId }) => ROLES[`${userId}:${workspaceId}`],
		serviceName: "todo-service",
		serviceVersion: "0.0.1",
	});

const errorCode = async (response: Response) => (await response.json()) as { code: string; data: { cause?: string } };

describe("todo-service HTTP service", () => {
	describe("Idempotency-Key on create", () => {
		const keyedPost = (title: string, userId = "member-1") => {
			const request = authedPost(createBody(title), userId);
			request.headers.set("idempotency-key", "key-1");
			return request;
		};

		it("creates once and replays the response to a retry", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			const first = await app.fetch(keyedPost("Write plan"));
			const retry = await app.fetch(keyedPost("Write plan"));

			expect(retry.status).toBe(200);
			expect(await retry.json()).toEqual(await first.json());
			expect(todo.create).toHaveBeenCalledTimes(1);
		});

		it("answers 409 to a key reused for another todo", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);
			await app.fetch(keyedPost("Write plan"));

			const response = await app.fetch(keyedPost("Another"));

			expect(response.status).toBe(409);
			expect(await errorCode(response)).toMatchObject({ code: "RESOURCE_CONFLICT", data: { cause: "idempotency_key_reused" } });
		});

		it("keeps each user's keys apart", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			await app.fetch(keyedPost("Write plan", "member-1"));
			await app.fetch(keyedPost("Write plan", "member-2"));

			expect(todo.create).toHaveBeenCalledTimes(2);
		});

		it("checks permission before replaying", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);
			await app.fetch(keyedPost("Write plan"));

			const response = await app.fetch(keyedPost("Write plan", "viewer-1"));

			expect(response.status).toBe(403);
		});
	});

	describe("update and versions", () => {
		const patch = (body: Record<string, unknown>, { key, userId = "member-1" }: { key?: string; userId?: string } = {}) =>
			new Request(`http://localhost/api/${TODO_ID}`, {
				body: JSON.stringify({ workspaceId: WORKSPACE_ID, ...body }),
				headers: { ...asUser(userId), "content-type": "application/json", ...(key && { "idempotency-key": key }) },
				method: "PATCH",
			});

		it("passes the change and its version to the repository", async () => {
			const todo = createTodoDouble();
			todo.update.mockResolvedValue(todoFixture({ title: "New" }));

			const response = await createApp(todo).fetch(patch({ title: "New", version: 2 }));

			expect(response.status).toBe(200);
			expect(todo.update).toHaveBeenCalledWith({
				done: undefined,
				id: TODO_ID,
				session: undefined,
				title: "New",
				version: 2,
				workspaceId: WORKSPACE_ID,
			});
		});

		it.each([
			["without a version", { title: "New" }],
			["that changes nothing", { version: 0 }],
			["with a title over 500 characters", { title: "x".repeat(501), version: 0 }],
		])("answers 400 to an update %s", async (_name, body) => {
			const todo = createTodoDouble();

			expect((await createApp(todo).fetch(patch(body))).status).toBe(400);
			expect(todo.update).not.toHaveBeenCalled();
		});

		it("refuses a viewer", async () => {
			const todo = createTodoDouble();

			expect((await createApp(todo).fetch(patch({ done: true, version: 0 }, { userId: "viewer-1" }))).status).toBe(403);
			expect(todo.update).not.toHaveBeenCalled();
		});

		it("answers 409 with version_outdated", async () => {
			const todo = createTodoDouble();
			todo.update.mockRejectedValue(new AppError("RESOURCE_CONFLICT", { cause: "version_outdated", resource: "todo" }));

			const response = await createApp(todo).fetch(patch({ done: true, version: 0 }));

			expect(response.status).toBe(409);
			expect(await errorCode(response)).toMatchObject({ data: { cause: "version_outdated", resource: "todo" } });
		});

		it("applies a repeated update once", async () => {
			const todo = createTodoDouble();
			todo.update.mockResolvedValue(todoFixture({ done: true }));
			const app = createApp(todo);
			const send = () => app.fetch(patch({ done: true, version: 0 }, { key: "update-1" }));

			const first = await send();

			expect(await (await send()).json()).toEqual(await first.json());
			expect(todo.update).toHaveBeenCalledTimes(1);
		});

		it("hands the transaction's session to the repository and saves the answer in it", async () => {
			const session = { id: "session" };
			const memory = createMemoryIdempotencyStore();
			const save = vi.fn(memory.save);
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			todo.update.mockResolvedValue(todoFixture());
			const app = createApp(todo, createAuditDouble(), {
				...memoryStores(),
				idempotency: {
					runInTransaction: <T>(work: (dbSession: never) => Promise<T>) => work(session as never),
					store: { ...memory, save, transactional: true },
					ttlMs: 1234,
				},
			});
			const create = authedPost(createBody());
			create.headers.set("idempotency-key", "create-1");

			await app.fetch(create);
			await app.fetch(patch({ done: true, version: 0 }, { key: "update-1" }));

			expect(todo.create).toHaveBeenCalledWith(expect.objectContaining({ session }));
			expect(todo.update).toHaveBeenCalledWith(expect.objectContaining({ session }));
			expect(save).toHaveBeenCalledWith(expect.any(String), expect.anything(), 1234, { session });
		});

		it("refuses a keyed write when the key store is down", async () => {
			const down = () => Promise.reject(new Error("down"));
			const todo = createTodoDouble();
			const app = createApp(todo, createAuditDouble(), {
				...memoryStores(),
				idempotency: { store: { claim: down, release: down, save: down }, ttlMs: 1000 },
			});

			expect((await app.fetch(patch({ done: true, version: 0 }, { key: "update-1" }))).status).toBe(500);
			expect(todo.update).not.toHaveBeenCalled();
		});

		it("deletes with the sent version", async () => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(todoFixture());
			todo.delete.mockResolvedValue(todoFixture());
			const request = new Request(`http://localhost/api/${TODO_ID}`, {
				body: JSON.stringify({ version: 3, workspaceId: WORKSPACE_ID }),
				headers: { ...asUser("member-1"), "content-type": "application/json" },
				method: "DELETE",
			});

			expect((await createApp(todo).fetch(request)).status).toBe(200);
			expect(todo.delete).toHaveBeenCalledWith({ id: TODO_ID, version: 3, workspaceId: WORKSPACE_ID });
		});
	});

	it("serves service metadata from the health route", async () => {
		const app = createApp();
		const response = await app.fetch(new Request("http://localhost/"));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			service: { name: "todo-service", version: "0.0.1" },
			status: "ok",
		});
	});

	it("serves an OpenAPI document describing the todo endpoints", async () => {
		const app = createApp();
		const response = await app.fetch(new Request("http://localhost/openapi.json"));
		const spec = (await response.json()) as { paths?: Record<string, unknown> };

		expect(response.status).toBe(200);
		expect(Object.keys(spec.paths ?? {}).sort()).toEqual(["/", "/{id}", "/{id}/complete"]);
	});

	it("answers a credentialed preflight from a trusted origin only", async () => {
		const app = createApp();
		const preflight = (origin: string) =>
			app.fetch(
				new Request("http://localhost/api/", {
					headers: { "access-control-request-method": "GET", origin },
					method: "OPTIONS",
				})
			);

		const trusted = await preflight(ORIGIN);
		const untrusted = await preflight("http://evil.example");

		expect(trusted.headers.get("access-control-allow-origin")).toBe(ORIGIN);
		expect(trusted.headers.get("access-control-allow-credentials")).toBe("true");
		expect(untrusted.headers.get("access-control-allow-origin")).not.toBe("http://evil.example");
	});

	describe("list", () => {
		it("rejects a caller without a credential", async () => {
			const todo = createTodoDouble();
			const app = createApp(todo);

			const response = await app.fetch(list());

			expect(response.status).toBe(401);
			expect(todo.list).not.toHaveBeenCalled();
		});

		it("rejects a user who is not a member of the workspace", async () => {
			const todo = createTodoDouble();
			const app = createApp(todo);

			const response = await app.fetch(list("stranger-1"));

			expect(response.status).toBe(403);
			expect(await errorCode(response)).toMatchObject({ code: "USER_UNAUTHORIZED", data: { cause: "not_a_member" } });
			expect(todo.list).not.toHaveBeenCalled();
		});

		it("lets a viewer read the workspace's todos", async () => {
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [todoFixture()] });
			const app = createApp(todo);

			const response = await app.fetch(list("viewer-1"));

			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ items: [todoFixture()] });
			expect(todo.list).toHaveBeenCalledWith({ limit: 50, workspaceId: WORKSPACE_ID });
		});

		it("passes the page asked for, of at most 100 todos", async () => {
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [], nextCursor: TODO_ID });
			const app = createApp(todo);
			const page = (query: string) =>
				app.fetch(new Request(`http://localhost/api/?workspaceId=${WORKSPACE_ID}&${query}`, { headers: asUser("viewer-1") }));

			const response = await page(`cursor=${TODO_ID}&limit=100`);

			expect(await response.json()).toEqual({ items: [], nextCursor: TODO_ID });
			expect(todo.list).toHaveBeenCalledWith({ cursor: TODO_ID, limit: 100, workspaceId: WORKSPACE_ID });
			expect((await page("limit=101")).status).toBe(400);
			expect((await page("limit=0")).status).toBe(400);
			expect((await page("cursor=nope")).status).toBe(400);
			expect(todo.list).toHaveBeenCalledTimes(1);
		});

		it("lists and creates todos while Redis is down", async () => {
			const down = () => Promise.reject(new Error("Redis is down"));
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [todoFixture()] });
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo, createAuditDouble(), {
				cache: { ...memoryStores().cache, get: down, invalidateTag: down, set: down },
				idempotency: memoryStores().idempotency,
				rateLimiter: { check: down },
			});

			expect((await app.fetch(list("viewer-1"))).status).toBe(200);
			expect((await app.fetch(authedPost(createBody()))).status).toBe(200);
			expect(todo.create).toHaveBeenCalledOnce();
		});

		it("serves a cached list on a second call without hitting the domain again", async () => {
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [] });
			const app = createApp(todo);

			await app.fetch(list("viewer-1"));
			const response = await app.fetch(list("viewer-1"));

			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ items: [] });
			expect(todo.list).toHaveBeenCalledTimes(1);
		});

		it("never serves a cached list to a caller who may not read it", async () => {
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [todoFixture()] });
			const app = createApp(todo);
			await app.fetch(list("viewer-1"));

			const anonymous = await app.fetch(list());
			const stranger = await app.fetch(list("stranger-1"));

			expect(anonymous.status).toBe(401);
			expect(stranger.status).toBe(403);
		});

		it("keeps one workspace's cached list apart from another's", async () => {
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [] });
			const app = createApp(todo);
			ROLES[`viewer-1:${OTHER_WORKSPACE_ID}`] = "viewer";

			await app.fetch(list("viewer-1", WORKSPACE_ID));
			await app.fetch(list("viewer-1", OTHER_WORKSPACE_ID));

			expect(todo.list.mock.calls).toEqual([
				[{ limit: 50, workspaceId: WORKSPACE_ID }],
				[{ limit: 50, workspaceId: OTHER_WORKSPACE_ID }],
			]);
			delete ROLES[`viewer-1:${OTHER_WORKSPACE_ID}`];
		});
	});

	describe("create", () => {
		it("takes a title of 500 characters and refuses a longer one", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			expect((await app.fetch(authedPost(createBody("x".repeat(500))))).status).toBe(200);
			expect((await app.fetch(authedPost(createBody("x".repeat(501))))).status).toBe(400);
			expect(todo.create).toHaveBeenCalledTimes(1);
		});

		it("rejects creating a todo without a credential", async () => {
			const app = createApp();

			const response = await app.fetch(
				new Request("http://localhost/api/", {
					body: createBody(),
					headers: { "content-type": "application/json" },
					method: "POST",
				})
			);

			expect(response.status).toBe(401);
		});

		it("refuses a viewer", async () => {
			const todo = createTodoDouble();
			const app = createApp(todo);

			const response = await app.fetch(authedPost(createBody(), "viewer-1"));

			expect(response.status).toBe(403);
			expect(await errorCode(response)).toMatchObject({ code: "USER_UNAUTHORIZED", data: { cause: "insufficient_role" } });
			expect(todo.create).not.toHaveBeenCalled();
		});

		it("creates a todo owned by the caller in the workspace", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			const response = await app.fetch(authedPost(createBody()));

			expect(response.status).toBe(200);
			expect(todo.create).toHaveBeenCalledWith({ ownerId: "member-1", title: "Write plan", workspaceId: WORKSPACE_ID });
			expect(await response.json()).toMatchObject({ ownerId: "member-1", title: "Write plan", workspaceId: WORKSPACE_ID });
		});

		it("invalidates the cached list after creating a todo", async () => {
			const todo = createTodoDouble();
			todo.list.mockResolvedValue({ items: [] });
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			await app.fetch(list("viewer-1"));
			await app.fetch(authedPost(createBody()));
			await app.fetch(list("viewer-1"));

			expect(todo.list).toHaveBeenCalledTimes(2);
		});

		it("refuses creates over the per-IP limit with a 429 and a retry-after header", async () => {
			const todo = createTodoDouble();
			todo.create.mockResolvedValue(todoFixture());
			const app = createApp(todo);
			const createTodo = () =>
				app.fetch(
					new Request("http://localhost/api/", {
						body: createBody(),
						headers: { ...asUser("member-1"), "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
						method: "POST",
					})
				);

			const allowed = await Promise.all(Array.from({ length: 30 }, () => createTodo()));
			expect(allowed.map(({ status }) => status)).toEqual(Array.from({ length: 30 }, () => 200));
			const refused = await createTodo();

			expect(refused.status).toBe(429);
			expect(Number(refused.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
			expect(todo.create).toHaveBeenCalledTimes(30);
		});
	});

	describe("complete", () => {
		it("refuses a viewer", async () => {
			const todo = createTodoDouble();
			const app = createApp(todo);

			const response = await app.fetch(complete("viewer-1"));

			expect(response.status).toBe(403);
			expect(todo.complete).not.toHaveBeenCalled();
		});

		it("completes a todo for a member", async () => {
			const todo = createTodoDouble();
			todo.complete.mockResolvedValue(todoFixture({ done: true }));
			const app = createApp(todo);

			const response = await app.fetch(complete("member-1"));

			expect(response.status).toBe(200);
			expect(todo.complete).toHaveBeenCalledWith({ id: TODO_ID, workspaceId: WORKSPACE_ID });
		});
	});

	describe("delete", () => {
		it("refuses a caller without a credential", async () => {
			const app = createApp();

			const response = await app.fetch(
				new Request(`http://localhost/api/${TODO_ID}`, {
					body: JSON.stringify({ workspaceId: WORKSPACE_ID }),
					headers: { "content-type": "application/json" },
					method: "DELETE",
				})
			);

			expect(response.status).toBe(401);
		});

		it("refuses a viewer", async () => {
			const todo = createTodoDouble();
			const app = createApp(todo);

			const response = await app.fetch(remove("viewer-1"));

			expect(response.status).toBe(403);
			expect(todo.delete).not.toHaveBeenCalled();
		});

		it("lets a member delete their own todo", async () => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(todoFixture({ ownerId: "member-1" }));
			todo.delete.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			const response = await app.fetch(remove("member-1"));

			expect(response.status).toBe(200);
			expect(await response.json()).toEqual({ id: TODO_ID });
			expect(todo.delete).toHaveBeenCalledWith({ id: TODO_ID, workspaceId: WORKSPACE_ID });
		});

		it("records the deletion as an audit row with the caller, workspace and todo", async () => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(todoFixture({ ownerId: "member-1" }));
			todo.delete.mockResolvedValue(todoFixture());
			const audit = createAuditDouble();

			await createApp(todo, audit).fetch(remove("member-1"));

			expect(audit.record).toHaveBeenCalledTimes(1);
			expect(audit.record.mock.calls[0]?.[0]).toMatchObject({
				action: "todo.deleted",
				actor: { id: "member-1", type: "user" },
				context: { service: "todo-service" },
				outcome: "success",
				target: { id: TODO_ID, type: "todo" },
				workspaceId: WORKSPACE_ID,
			});
		});

		it("records a denied row for a viewer and a failed row for a missing todo", async () => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(undefined);
			const audit = createAuditDouble();
			const app = createApp(todo, audit);

			await app.fetch(remove("viewer-1"));
			await app.fetch(remove("owner-1"));

			expect(audit.record.mock.calls.map(([event]) => (event as { outcome: string }).outcome)).toEqual(["denied", "failed"]);
		});

		it("refuses a member deleting another member's todo", async () => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(todoFixture({ ownerId: "member-2" }));
			const app = createApp(todo);

			const response = await app.fetch(remove("member-1"));

			expect(response.status).toBe(403);
			expect(await errorCode(response)).toMatchObject({ code: "USER_UNAUTHORIZED", data: { cause: "insufficient_role" } });
			expect(todo.delete).not.toHaveBeenCalled();
		});

		it.each(["admin-1", "owner-1"])("lets %s delete any member's todo", async (userId) => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(todoFixture({ ownerId: "member-2" }));
			todo.delete.mockResolvedValue(todoFixture());
			const app = createApp(todo);

			const response = await app.fetch(remove(userId));

			expect(response.status).toBe(200);
			expect(todo.delete).toHaveBeenCalledTimes(1);
		});

		it("answers RESOURCE_NOT_FOUND for a todo id that is not in the workspace", async () => {
			const todo = createTodoDouble();
			todo.findById.mockResolvedValue(undefined);
			const app = createApp(todo);

			const response = await app.fetch(remove("admin-1"));

			expect(response.status).toBe(404);
			expect(await errorCode(response)).toMatchObject({ code: "RESOURCE_NOT_FOUND" });
			expect(todo.findById).toHaveBeenCalledWith({ id: TODO_ID, workspaceId: WORKSPACE_ID });
			expect(todo.delete).not.toHaveBeenCalled();
		});

		it("refuses an admin of one workspace deleting through another workspace id", async () => {
			const todo = createTodoDouble();
			const app = createApp(todo);

			const response = await app.fetch(remove("admin-1", OTHER_WORKSPACE_ID));

			expect(response.status).toBe(403);
			expect(await errorCode(response)).toMatchObject({ data: { cause: "not_a_member" } });
			expect(todo.findById).not.toHaveBeenCalled();
		});
	});

	it("answers a body that is not JSON with the contract's SYNTAX_ERROR", async () => {
		const todo = createTodoDouble();
		const app = createApp(todo);

		const response = await app.fetch(authedPost("{not json"));

		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ code: "SYNTAX_ERROR", data: { cause: expect.any(String) }, defined: true });
		expect(todo.create).not.toHaveBeenCalled();
	});

	it("answers invalid input with INPUT_VALIDATION_ERROR and its issues", async () => {
		const app = createApp();

		const response = await app.fetch(authedPost(JSON.stringify({ title: 5, workspaceId: WORKSPACE_ID })));

		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({
			code: "INPUT_VALIDATION_ERROR",
			data: { issues: [expect.objectContaining({ path: ["title"] })] },
		});
	});

	it.each([
		["a database error", new MongoServerError({ code: 11_000, errmsg: 'E11000 duplicate key: { title: "secret" }' })],
		["an unexpected error", new Error("secret internal detail")],
		["a SyntaxError thrown by the procedure", new SyntaxError("secret stored blob")],
	])("answers %s with a bare INTERNAL_SERVICE_ERROR", async (_label, error) => {
		const todo = createTodoDouble();
		todo.create.mockRejectedValue(error);
		const app = createApp(todo);

		const response = await app.fetch(authedPost(createBody()));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual(INTERNAL_SERVICE_ERROR_BODY);
	});

	it("answers a response that breaks the contract with a bare INTERNAL_SERVICE_ERROR", async () => {
		const todo = createTodoDouble();
		todo.create.mockResolvedValue({ id: "secret" } as never);
		const app = createApp(todo);

		const response = await app.fetch(authedPost(createBody()));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual(INTERNAL_SERVICE_ERROR_BODY);
	});
});

describe("todo service auth failure metric", () => {
	it("starts at zero and counts each request without a credential", async () => {
		authFailures.add.mockClear();
		const app = createApp();

		const response = await app.fetch(list());

		expect(response.status).toBe(401);
		expect(authFailures.add.mock.calls).toEqual([[0], [1]]);
	});
});

describe("loadTodoServiceConfig", () => {
	it("keeps idempotency keys for 30 days, and refuses to start with less", () => {
		vi.stubEnv("MONGO_URI", "mongodb://localhost:27017");
		vi.stubEnv("TODO_SERVICE_API_ADDRESS", "http://localhost:33002");
		vi.stubEnv("TODO_SERVICE_REDIS_URI", "redis://localhost:6379");
		const ttl = (value?: string) => {
			vi.stubEnv("TODO_SERVICE_IDEMPOTENCY_TTL_MS", value);
			return loadTodoServiceConfig().idempotencyTtlMs;
		};

		expect(ttl()).toBe(30 * 86_400_000);
		expect(ttl("5184000000")).toBe(60 * 86_400_000);
		expect(() => ttl("2591999999")).toThrow();
		vi.unstubAllEnvs();
	});
});
