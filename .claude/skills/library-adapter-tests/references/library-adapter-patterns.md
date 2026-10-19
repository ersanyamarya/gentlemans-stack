# Library and Adapter Test Patterns

## Typed Consumer Double

```typescript
import { createDependencyDouble } from "@gentlemans-stack/test-support";
import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";

const todo = createDependencyDouble<TodoDomainRepository>(["list", "create", "complete", "delete"]);
todo.list.mockResolvedValue([]);
```

Keep resource-specific wrappers local when naming improves readability:

```typescript
const createTodoDouble = () => createDependencyDouble<TodoDomainRepository>(["list", "create", "complete", "delete"]);
```

Do not export Vitest mocks from production adapter modules.

## Configuration

```typescript
afterEach(() => {
	vi.unstubAllEnvs();
});

it("loads and transforms described environment keys", () => {
	vi.stubEnv("EXAMPLE_PORT", "3100");

	const config = loadConfigFromEnv(configSchema);

	expect(config.port).toBe(3100);
});
```

## Structural Logger

```typescript
const logger = {
	set: vi.fn(),
};

const requestLogger = getRequestLogger(logger);
requestLogger.appendStep("todo.repository.complete");

expect(logger.set).toHaveBeenCalledWith({ steps: "todo.repository.complete" });
```

## Auth Provider — Dev

```typescript
import { createDevAuthProvider } from "@gentlemans-stack/auth";

it("trusts the bearer token as the principal id with the configured roles", () => {
	const provider = createDevAuthProvider({ roles: ["admin"] });

	expect(provider.verifyToken("some-token")).toEqual({ claims: {}, id: "some-token", roles: ["admin"] });
});

it("falls back to dev-user when the token is empty", () => {
	const provider = createDevAuthProvider();

	expect(provider.verifyToken("")).toEqual({ claims: {}, id: "dev-user", roles: ["admin"] });
});
```

## Auth Provider — JWT

```typescript
import { createJwtAuthProvider } from "@gentlemans-stack/auth";
import { SignJWT } from "jose";

const secret = new TextEncoder().encode("test-only-secret-do-not-reuse");

it("resolves a valid signed token to a principal", async () => {
	const token = await new SignJWT({ roles: ["admin"] })
		.setProtectedHeader({ alg: "HS256" })
		.setSubject("user-1")
		.sign(secret);
	const provider = createJwtAuthProvider({ secret: "test-only-secret-do-not-reuse" });

	await expect(provider.verifyToken(token)).resolves.toEqual({ claims: {}, id: "user-1", roles: ["admin"] });
});

it("rejects an expired token", async () => {
	const token = await new SignJWT({ roles: [] })
		.setProtectedHeader({ alg: "HS256" })
		.setExpirationTime("-1s")
		.sign(secret);
	const provider = createJwtAuthProvider({ secret: "test-only-secret-do-not-reuse" });

	await expect(provider.verifyToken(token)).rejects.toThrow();
});
```

## Connector Integration (MongoDB)

Use only when testing the connector's own connection/lifecycle behavior, not a consumer of it — see `domain-repository-tests` for repository-level MongoDB integration tests, which use `mongodb-memory-server` directly rather than going through `createMongoDBConnector`.

```typescript
let connector: ReturnType<typeof createMongoDBConnector>;

afterEach(async () => {
	await connector?.disconnect();
});

it("connects and reports a healthy connection", async () => {
	connector = createMongoDBConnector(logger, { name: "test-mongodb", options: {}, uri: mongoServer.getUri() });

	const { healthCheck } = await connector.connect();

	expect(healthCheck()).toMatchObject({ status: "up" });
});
```

## Connector Integration (SMTP)

Mock `nodemailer.createTransport` at the module boundary unless you are specifically testing wire-level SMTP behavior against a local test server (e.g. Mailpit/`smtp-server`):

```typescript
vi.mock("nodemailer", () => ({
	createTransport: vi.fn(() => ({ sendMail: vi.fn().mockResolvedValue({ messageId: "test-id" }) })),
}));
```

## Review Matrix

| Concern                        | Unit test                              | Adapter integration               |
| --------------------------------- | ----------------------------------------- | ------------------------------------ |
| Pure transforms/branching         | Yes                                        | No                                    |
| Consumer interaction               | Mock adapter                               | No                                    |
| Protocol serialization             | No                                          | Real ephemeral dependency            |
| Connection/pool lifecycle          | No                                          | Real ephemeral dependency            |
| JWT signature/expiry verification  | Locally-signed test token                  | N/A                                   |
| Retry/timeout policy               | Inject clock/transport where possible      | Only when protocol behavior matters  |
| External SDK calls                 | Mock module boundary                       | Explicit sandbox/local server only   |
| Environment parsing                | Stub environment                           | No                                    |
