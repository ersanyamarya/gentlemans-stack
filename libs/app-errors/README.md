# app-errors

Backend-only error handling: `AppError` for the errors code throws on purpose, and `handleError`, which classifies anything
thrown during a request. Public codes, statuses and metadata schemas live in `app-error-model`; this
package adds the private side (internal codes and diagnostic context) and must never be imported by contracts or clients.

## Install

```bash
pnpm add @gentlemans-stack/app-errors @orpc/server zod
```

Required peers: `@orpc/server` ^1.17.4 and `zod` ^4.6.7.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.

The stack packages are released together; upgrade them together.

## Example

```ts
import { AppError, handleError } from "@gentlemans-stack/app-errors";

try {
	throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" }, { query: { id: "42" } });
} catch (error) {
	const { data, httpStatus } = handleError(error);
	console.log(httpStatus, data); // `query` is private context and is not part of the public data
}
```

## API

- `AppError` (class), `isAppError`, `handleError`: throw, classify and normalize errors.
- `allowedErrors`: helpers for error classification.
- Types: `AppErrorCodes`, `AppErrorContext`, `AppErrorMetadata`, `AllowedError`, `ClassifiedError`, `ErrorHandlerReturnType`, `InternalErrorCode`.

## Throwing

```ts
throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" }, { query: { id } });
```

`metadata` (second argument) is parsed against the code's public schema and is sent to the client. `context` (third argument)
is private: it is logged as `diagnosticContext` and never sent.

A server-side fault that the caller cannot fix, such as a procedure with no RBAC intent in its contract meta, is an
`INTERNAL_SERVICE_ERROR` whose reason stays in the context.

```ts
throw new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent", path });
```

There is no public `CONFIGURATION_ERROR`; see [`docs/learnings.md`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/learnings.md) (plan 3.4).

## Classifying

`handleError(error)` returns `{ appErrorCode, data, errorMessage, errorName, httpStatus }` (the public part) plus
`internalErrorCode`, `diagnosticContext` and `where` (stack file, private). [`libs/server-setup`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/libs/server-setup) is its only caller: it logs the
whole record with the request's evlog logger and sends only the public part as an `ORPCError`.

| Thrown | Public code (status) | Public `data` | `internalErrorCode` | `diagnosticContext` |
| --- | --- | --- | --- | --- |
| `AppError(code, metadata, context)` | `code` (its status) | `metadata` | `code` | `context` |
| oRPC input validation failure | `INPUT_VALIDATION_ERROR` (400) | `{ issues }` | `INPUT_VALIDATION_ERROR` | none |
| oRPC output validation failure | `INTERNAL_SERVICE_ERROR` (500) | `{}` | `OUTPUT_VALIDATION_ERROR` | `{ issues, validationMessage }` |
| a MongoDB driver error (`error.name` starts with `Mongo`; the driver is never imported) | `INTERNAL_SERVICE_ERROR` (500) | `{}` | `MONGO_DB_ERROR` | `{ code, errmsg }` |
| anything else, including a `SyntaxError` thrown by a procedure | `INTERNAL_SERVICE_ERROR` (500) | `{}` | `UNKNOWN_ERROR` | `{ cause: message }` |

A request body that is not JSON fails before any procedure runs; [`libs/server-setup`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/libs/server-setup) turns it into
`AppError("SYNTAX_ERROR", { cause })` (400) and sends it through the same path.

## Commands

For contributors to the stack:

```bash
pnpm nx run app-errors:typecheck   # type-check the package
pnpm nx run app-errors:test        # run the Vitest suite
```
