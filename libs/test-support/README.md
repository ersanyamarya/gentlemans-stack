# test-support

Test utilities for isolated tests: mocks, log doubles, and context builders.

## Install

```bash
pnpm add -D @gentlemans-stack/test-support @orpc/server vitest
```

Required peers: `@orpc/server` ^1.17.4 and `vitest` ^5.1.2.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.

The stack packages are released together; upgrade them together.

## API

- `createDependencyDouble<T>(methodNames: readonly (keyof T)[]): DependencyDouble<T>`: creates typed Vitest mocks for dependency methods.
- `createRequestLoggerDouble<TLogger>(): TLogger & RequestLoggerDouble`: creates mock logger with `appendStep`, `error`, `info`, `set`, `setContext`, `setUser`, `warn`.
- `createRequestContext<T>(overrides?)?`: creates an authenticated test context with `headers`, `id`, `logger`, and `roles`.
- `createPassThroughMiddleware<TContext>(): TMiddleware`: an oRPC middleware that forwards context unchanged.
- `generateObjectId(): string`: creates a serialized MongoDB ObjectId for tests.

### Types

- `DependencyDouble<T>`: `{ [K in keyof T]: Mock<(...args: Parameters<T[K]>) => ReturnType<T[K]>> }`
- `RequestLoggerDouble`: structural logger spies for testing.
- `TestRequestContext<TLogger>`: authenticated context shape for handler tests.

## Usage

```ts
import { createDependencyDouble, createRequestContext } from "@gentlemans-stack/test-support";

type User = { id: string; name: string };

const db = createDependencyDouble<{ findOne: (id: string) => Promise<User> }>(["findOne"]);
db.findOne.mockResolvedValue({ id: "u1", name: "Ada" });

const context = createRequestContext({ roles: ["admin"] });
```

## Contributor commands

```bash
pnpm nx run test-support:typecheck   # type-check the package
```