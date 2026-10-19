# Handler and Transport Patterns

Adapt these patterns to actual contracts and dependency types. Build valid data from shared schemas; do not silence invalid fixtures with casts. All examples below are drawn from `services/todo-service/__tests__/app.spec.ts` — read that file for the full, current version.

## Transport Spec (recommended default)

Drive the service's real composition root through its Fetch-compatible `app.fetch`, injecting a dependency double for the domain repository:

```typescript
import { createDependencyDouble } from "@gentlemans-stack/test-support";
import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";
import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { createTodoServiceApp, type TodoServiceDomains } from "../src/lib/create-app";

const createTodoDouble = () => createDependencyDouble<TodoDomainRepository>(["list", "create", "complete", "delete"]);

const createApp = (todo: ReturnType<typeof createTodoDouble> = createTodoDouble()) =>
	createTodoServiceApp({
		domains: { todo } as unknown as TodoServiceDomains,
		getHealthData: undefined,
		serviceName: "todo-service",
		serviceVersion: "0.0.1",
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
});
```

## Auth Denial

```typescript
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
```

## Dependency Failure

```typescript
const expectedError = new Error("database unavailable");
todo.create.mockRejectedValue(expectedError);

const response = await app.fetch(
	new Request("http://localhost/api/", {
		body: JSON.stringify({ title: "Write plan" }),
		headers: { authorization: "Bearer dev-token", "content-type": "application/json" },
		method: "POST",
	})
);

expect(response.status).toBeGreaterThanOrEqual(500);
```

## Contract Validation

Invoke through the real router so input/output schemas execute. Assert rejection/status and that the dependency was not called; do not test Zod itself exhaustively.

## OpenAPI Route Coverage

```typescript
it("serves an OpenAPI document describing the todo endpoints", async () => {
	const app = createApp();
	const response = await app.fetch(new Request("http://localhost/openapi.json"));
	const spec = (await response.json()) as { paths?: Record<string, unknown> };

	expect(response.status).toBe(200);
	expect(Object.keys(spec.paths ?? {}).sort()).toEqual(["/", "/{id}", "/{id}/complete"]);
});
```

## Isolated Middleware Spec (auth/role logic itself)

Only when testing `createAuthenticateMiddleware`/`requireRole` directly, rather than through a full service app — inject a fake `AuthProvider`:

```typescript
import { createAuthenticateMiddleware, requireRole } from "@gentlemans-stack/auth";
import type { AuthProvider } from "@gentlemans-stack/auth";

const fakeAuthProvider: AuthProvider = { verifyToken: vi.fn() };

it("rejects an insufficient role", async () => {
	(fakeAuthProvider.verifyToken as Mock).mockResolvedValue({ claims: {}, id: "user-1", roles: ["viewer"] });
	// build a minimal context + call the middleware chain directly, or through createRouterClient
	// on a tiny test router guarded by requireRole("admin")
});
```

## Review Matrix

| Concern                     | Handler/transport unit         | Notes                                         |
| ---------------------------- | -------------------------------- | ---------------------------------------------- |
| Contract validation          | Yes, through the real router     | Don't re-test Zod itself exhaustively         |
| Handler branching            | Exhaustive meaningful paths      |                                                |
| Repository calls             | Typed double                     | Never a real Mongo connection                 |
| Persistence/schema/query     | No                                | See `domain-repository-tests`                 |
| Token verification           | Real `DevAuthProvider` via header, or a fake `AuthProvider` when testing middleware in isolation | Never a real JWKS/secret |
| Auth/role boundary           | Arrange bearer header + roles    | 401 (no/invalid token) vs. 403 (wrong role)   |
| HTTP status/headers/routes   | Yes                               | Drive through `app.fetch`                     |
