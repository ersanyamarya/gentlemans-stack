# rate-limit

Fixed-window rate limiting with pluggable stores and an oRPC middleware driven by procedure metadata.

## Install

```bash
pnpm add @gentlemans-stack/rate-limit @orpc/server
```

Required peer: `@orpc/server` ^1.17.4.
Optional peer `ioredis` ^6.2.0: needed only for `createRedisRateLimitProvider`, which takes a connected `Redis` client. The memory provider does not need it.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";

// The memory provider is for tests and local development only.
const limiter = createRateLimiter(createMemoryRateLimitProvider());
const result = await limiter.check({ key: "ip:203.0.113.7", limit: 5, windowMs: 60_000 });
console.log(result.allowed, result.remaining);
```

## API

- `createRateLimiter`, `createRateLimitMiddleware`: the limiter and its oRPC middleware.
- `createMemoryRateLimitProvider`, `createRedisRateLimitProvider`: storage providers.
- `assertValidRateLimit`: validates a rule at startup.
- Types: `RateLimitRule`, `RateLimitMeta`, `RateLimitProvider`, `RateLimitMiddleware`, and others in `src/lib`.

## Layers

- `RateLimitProvider` atomically adds one hit to a window and returns the new count and the window's reset time. This is the only operation the limiter needs, which is why `CacheProvider` (get, then set) is not reused: two simultaneous requests would both read the same count.
- `createRateLimiter` turns hits into an allow or refuse decision with `remaining` and `retryAfterMs`.
- `createMemoryRateLimitProvider` keeps windows in process memory. Use it for tests and local development only.
- `createRedisRateLimitProvider` runs `INCR` and `PEXPIRE` in one Lua script. It never owns the Redis connection.
- `createRateLimitMiddleware` reads each procedure's `rateLimit` meta and refuses calls over the limit with the error built by the caller and a `retry-after` response header.

The library has no database dependency. The MongoDB provider lives in [`connectors/mongodb-connector`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/connectors/mongodb-connector).

## Usage

```ts
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createRedisRateLimitProvider } from "@gentlemans-stack/rate-limit/redis-rate-limit-provider";

const rateLimiter = createRateLimiter(createRedisRateLimitProvider(redis, { namespace: "my-service", now: undefined }));
```

Declare the metadata on the contract, then per procedure. Each rule names a dimension (`by`), a `limit` and a `windowMs`.

```ts
const create = base.route({ ... }).meta({
	rateLimit: {
		rules: [{ by: "ip", limit: 30, windowMs: 60_000 }],
	},
});
```

Every rule is checked in order and the call is refused if any one is over its limit. Give each dimension at most one rule.
The middleware asks `resolveSubject` for each dimension's subject. Returning `undefined` skips that dimension, so throw for a dimension you do not know, or its limit is never applied. Keep raw personal
data out of the subject: hash it before it reaches the store.

```ts
const rateLimit = createRateLimitMiddleware<AppContext>({
	createLimitExceededError: ({ retryAfterSeconds }) => new AppError("RATE_LIMIT_EXCEEDED", { cause: "too_many_requests" }),
	resolveSubject: ({ context, dimension, input }) => ...,
});
const implementer = implement(contract).$context<AppContext>().use(rateLimit);
```

`AppContext` must provide `logger`, `rateLimiter`, and `responseHeaders` (a `Headers` the transport copies onto the response).

When the store fails, a procedure with no `onStoreFailure` or `onStoreFailure: "closed"` (the default) rethrows the store error, so the call is refused. `"open"` logs a warning and lets the call through; use it only where availability matters more than the limit.

## Commands

For contributors to the stack:

```bash
pnpm nx run rate-limit:typecheck   # type-check the package
pnpm nx run rate-limit:test        # run the Vitest suite
```
