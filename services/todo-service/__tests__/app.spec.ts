import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createDependencyDouble } from "@gentlemans-stack/test-support";
import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";
import { MongoServerError } from "mongodb";
import { describe, expect, it } from "vitest";
import { createTodoServiceApp, type TodoServiceDomains } from "../src/lib/create-app";

const TODO_ID = "507f1f77bcf86cd799439011";
const todoFixture = (overrides: Partial<{ done: boolean; title: string }> = {}) => ({
	createdAt: "2026-09-15T10:30:00.000Z",
	done: false,
	id: TODO_ID,
	title: "Write plan",
	...overrides,
});

const authedPost = (body: string) =>
	new Request("http://localhost/api/", {
		body,
		headers: { authorization: "Bearer dev-token", "content-type": "application/json" },
		method: "POST",
	});

const INTERNAL_SERVICE_ERROR_BODY = {
	code: "INTERNAL_SERVICE_ERROR",
	data: {},
	defined: true,
	message: "An unexpected error occurred while processing the request.",
	status: 500,
};

const createTodoDouble = () => createDependencyDouble<TodoDomainRepository>(["list", "create", "complete", "delete"]);

const createApp = (todo: ReturnType<typeof createTodoDouble> = createTodoDouble()) =>
	createTodoServiceApp({
		cache: createCacheStore(createMemoryCacheProvider()),
		domains: { todo } as unknown as TodoServiceDomains,
		getHealthData: undefined,
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		serviceName: "todo-service",
		serviceVersion: "0.0.1",
	});

describe("todo-service HTTP service", () => {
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

	it("lists todos without authentication", async () => {
		const todo = createTodoDouble();
		todo.list.mockResolvedValue([]);
		const app = createApp(todo);

		const response = await app.fetch(new Request("http://localhost/api/"));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual([]);
	});

	it("rejects creating a todo without a bearer token", async () => {
		const app = createApp();

		const response = await app.fetch(
			new Request("http://localhost/api/", {
				body: JSON.stringify({ title: "Write plan" }),
				headers: { "content-type": "application/json" },
				method: "POST",
			})
		);

		expect(response.status).toBe(401);
	});

	it("serves a cached list on a second call without hitting the domain again", async () => {
		const todo = createTodoDouble();
		todo.list.mockResolvedValue([]);
		const app = createApp(todo);

		await app.fetch(new Request("http://localhost/api/"));
		const response = await app.fetch(new Request("http://localhost/api/"));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual([]);
		expect(todo.list).toHaveBeenCalledTimes(1);
	});

	it("invalidates the cached list after creating a todo", async () => {
		const todo = createTodoDouble();
		todo.list.mockResolvedValue([]);
		todo.create.mockResolvedValue(todoFixture());
		const app = createApp(todo);

		await app.fetch(new Request("http://localhost/api/"));
		await app.fetch(
			new Request("http://localhost/api/", {
				body: JSON.stringify({ title: "Write plan" }),
				headers: { authorization: "Bearer dev-token", "content-type": "application/json" },
				method: "POST",
			})
		);
		await app.fetch(new Request("http://localhost/api/"));

		expect(todo.list).toHaveBeenCalledTimes(2);
	});

	it("creates a todo for an authenticated caller", async () => {
		const todo = createTodoDouble();
		todo.create.mockResolvedValue(todoFixture());
		const app = createApp(todo);

		const response = await app.fetch(
			new Request("http://localhost/api/", {
				body: JSON.stringify({ title: "Write plan" }),
				headers: { authorization: "Bearer dev-token", "content-type": "application/json" },
				method: "POST",
			})
		);

		expect(response.status).toBe(200);
		expect(todo.create).toHaveBeenCalledWith("Write plan");
		expect(await response.json()).toMatchObject({ title: "Write plan" });
	});

	it("refuses creates over the per-IP limit with a 429 and a retry-after header", async () => {
		const todo = createTodoDouble();
		todo.create.mockResolvedValue(todoFixture());
		const app = createApp(todo);
		const createTodo = () =>
			app.fetch(
				new Request("http://localhost/api/", {
					body: JSON.stringify({ title: "Write plan" }),
					headers: {
						authorization: "Bearer dev-token",
						"content-type": "application/json",
						"x-forwarded-for": "203.0.113.7",
					},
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

	it("completes a todo for an authenticated caller", async () => {
		const todo = createTodoDouble();
		todo.complete.mockResolvedValue(todoFixture({ done: true }));
		const app = createApp(todo);

		const response = await app.fetch(
			new Request(`http://localhost/api/${TODO_ID}/complete`, {
				headers: { authorization: "Bearer dev-token" },
				method: "POST",
			})
		);

		expect(response.status).toBe(200);
		expect(todo.complete).toHaveBeenCalledWith(TODO_ID);
	});

	it("deletes a todo for an authenticated caller", async () => {
		const todo = createTodoDouble();
		todo.delete.mockResolvedValue(todoFixture());
		const app = createApp(todo);

		const response = await app.fetch(
			new Request(`http://localhost/api/${TODO_ID}`, {
				headers: { authorization: "Bearer dev-token" },
				method: "DELETE",
			})
		);

		expect(response.status).toBe(200);
		expect(todo.delete).toHaveBeenCalledWith(TODO_ID);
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

		const response = await app.fetch(authedPost(JSON.stringify({ title: 5 })));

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

		const response = await app.fetch(authedPost(JSON.stringify({ title: "Write plan" })));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual(INTERNAL_SERVICE_ERROR_BODY);
	});

	it("answers a response that breaks the contract with a bare INTERNAL_SERVICE_ERROR", async () => {
		const todo = createTodoDouble();
		todo.create.mockResolvedValue({ id: "secret" } as never);
		const app = createApp(todo);

		const response = await app.fetch(authedPost(JSON.stringify({ title: "Write plan" })));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual(INTERNAL_SERVICE_ERROR_BODY);
	});
});
