# idempotency

Makes a retried request safe: a procedure runs once per `Idempotency-Key` and replays its first response.

## Install

```bash
pnpm add @gentlemans-stack/idempotency @orpc/server
```

Required peer: `@orpc/server` ^1.17.4.
Optional peer `ioredis` ^6.2.0: needed only for `createRedisIdempotencyStore`. The memory store does not need it.
Optional peer `mongoose` ^9.13.6: needed only for `createMongoIdempotencyStore`, for its types.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.
The package has no root entry: import each export from its file, such as `@gentlemans-stack/idempotency/memory-idempotency-store`.

The stack packages are released together; upgrade them together.

## API

- `createIdempotencyMiddleware`: the oRPC middleware driven by procedure metadata.
- `createMemoryIdempotencyStore`, `createRedisIdempotencyStore`, `createMongoIdempotencyStore`: storage. The MongoDB store
  keeps its records in `idempotency_keys` and adds `deleteSubject(subject)` for account deletion.
- Types: `IdempotencyStore`, `IdempotencyRecord`, `IdempotencyMeta`, `IdempotencyRefusal`.

## Behavior

A procedure opts in with `meta({ idempotent: true })`. The client sends the `Idempotency-Key` header.

| Call | Result |
| --- | --- |
| No header | Runs as usual |
| New key | Runs, and the response is kept for 24 hours, or `resultTtlMs` |
| Same key and input, finished | The saved response |
| Same key and input, still running | Refused: `request_in_progress` |
| Same key, different input | Refused: `idempotency_key_reused` |
| Empty key or over 255 characters | Refused: `idempotency_key_invalid` |
| The handler fails | The key is released, so a retry runs again |
| The store is down | Refused with the store's error, or run unprotected and logged with `onStoreFailure: "open"` |

## Usage

```ts
import { createIdempotencyMiddleware, type IdempotencyContext } from "@gentlemans-stack/idempotency/idempotency.middleware";
import { createRedisIdempotencyStore } from "@gentlemans-stack/idempotency/redis-idempotency-store";
import { Redis } from "ioredis";

type AppContext = IdempotencyContext & { principal: { id: string } };

const redis = new Redis("redis://localhost:6379");
const idempotency = createIdempotencyMiddleware<AppContext>({
	// Use the project's own error here, e.g. a RESOURCE_CONFLICT error.
	createError: (refusal) => new Error(refusal),
	resolveSubject: (context) => context.principal.id,
	store: createRedisIdempotencyStore(redis, { namespace: "my-service:idempotency" }),
});
```

Attach it after authentication and permission checks, and after the cache middleware, so it wraps only the handler. The output
must survive `JSON.stringify`. A replay still runs the middlewares before it, so an audited procedure records it again.

## One transaction with MongoDB

Pass `runInTransaction` (from `@gentlemans-stack/mongodb-connector/transaction`) with the MongoDB store, and the handler's writes
commit together with the saved response. It needs a replica set.

```ts
const store = createMongoIdempotencyStore(connection);
const idempotency = createIdempotencyMiddleware<AppContext, ClientSession>({
	createError: (refusal) => new Error(refusal),
	resolveSubject: (context) => context.principal.id,
	resultTtlMs: 30 * 86_400_000,
	runInTransaction: createRunInTransaction(connection),
	store,
});
```

Declare `dbSession?: ClientSession` in the context type. The handler reads `context.dbSession` and passes it to every write. It is set only for a call that claimed a key, and the handler
may run again when MongoDB retries the transaction.

## Limits

- Without `runInTransaction`, if the process dies after the write and before the response is saved, a retry after 60 seconds
  runs again.
- A handler that takes over 60 seconds can be run a second time by a retry. With `runInTransaction` and the MongoDB store only
  one of the two commits: `save` replaces the pending claim alone, and the other call fails and rolls its writes back.

## Contributor commands

```bash
pnpm nx run idempotency:typecheck   # type-check the package
pnpm nx test idempotency            # run the tests
```
