# idempotency

Makes a retried request safe: a procedure runs once per `Idempotency-Key` and replays its first response.

## API

- `createIdempotencyMiddleware`: the oRPC middleware driven by procedure metadata.
- `createMemoryIdempotencyStore`, `createRedisIdempotencyStore`: storage.
- Types: `IdempotencyStore`, `IdempotencyRecord`, `IdempotencyMeta`, `IdempotencyRefusal`.

## Behavior

A procedure opts in with `meta({ idempotent: true })`. The client sends the `Idempotency-Key` header.

| Call | Result |
| --- | --- |
| No header | Runs as usual |
| New key | Runs, and the response is kept for 24 hours |
| Same key and input, finished | The saved response |
| Same key and input, still running | Refused: `request_in_progress` |
| Same key, different input | Refused: `idempotency_key_reused` |
| Empty key or over 255 characters | Refused: `idempotency_key_invalid` |
| The handler fails | The key is released, so a retry runs again |
| The store is down | Refused with the store's error, or run unprotected and logged with `onStoreFailure: "open"` |

## Usage

```ts
const idempotency = createIdempotencyMiddleware<AppContext>({
	createError: (refusal) => new AppError("RESOURCE_CONFLICT", { cause: refusal, resource: "request" }),
	resolveSubject: (context) => context.principal.id,
	store: createRedisIdempotencyStore(redis, { namespace: "my-service:idempotency" }),
});
```

Attach it after authentication and permission checks, and after the cache middleware, so it wraps only the handler. The output
must survive `JSON.stringify`. A replay still runs the middlewares before it, so an audited procedure records it again.

## Limits

- If the process dies after the write and before the response is saved, a retry after 60 seconds runs again. Closing this needs
  a transaction or a unique index in the domain.
- A handler that takes over 60 seconds can be run a second time by a retry.
- There is no MongoDB store. A service without Redis that runs more than one instance needs one.

## Commands

```bash
pnpm nx run idempotency:typecheck   # type-check the package
pnpm nx test idempotency            # run the tests
```
