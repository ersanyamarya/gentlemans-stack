# request-logger

Request-scoped logging helpers that augment an `AuditableLogger` with steps, context, and user info.

## API

- `getRequestLogger(logger)`: wraps an `AuditableLogger` with additional methods.
- `RequestLogger`: the type returned by `getRequestLogger`.

### Methods

- `appendStep(step: string)`: adds a step to the log, displayed as `step1 ⏭︎ step2`.
- `setContext(context: Record<string, unknown>)`: adds arbitrary context data.
- `setUser(userId: string, userName?: string)`: sets user identity on the log.

## Usage

```ts
const logger = getRequestLogger(c.get("log")); // the evlog logger of the current Hono request
logger.appendStep("database-query");
logger.setUser(user.id, user.email);
logger.setContext({ requestId: request.id });
```

## Commands

```bash
pnpm nx run request-logger:typecheck   # type-check the package
```