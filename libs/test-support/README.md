# test-support

Test utilities for isolated tests: mocks, log doubles, and context builders.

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
const db = createDependencyDouble<{ findOne: (id: string) => Promise<User> }>(["findOne"]);
db.findOne.mockResolvedValue(user);

const context = createRequestContext({ roles: ["admin"] });
```

## Commands

```bash
pnpm nx run test-support:typecheck   # type-check the package
```