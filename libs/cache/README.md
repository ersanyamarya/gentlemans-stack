# cache

Provider-agnostic JSON caching with in-memory and Redis adapters.

## Install

```bash
pnpm add @gentlemans-stack/cache @orpc/server
```

Required peer: `@orpc/server` ^1.17.4.
Optional peer `ioredis` ^6.2.0: needed only for `createRedisCacheProvider`, which takes a connected `Redis` client from ioredis. The in-memory provider does not need it.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";

const cache = createCacheStore(createMemoryCacheProvider(), { defaultTtlMs: 60_000 });
console.log(await cache.getOrSet("greeting", async () => "hello")); // "hello"
```

## API

- `createCacheStore` (config: `CacheStoreConfig`): the store contract the services use.
- `createMemoryCacheProvider`, `createRedisCacheProvider`: storage providers.
- `createCacheMiddleware`: oRPC middleware; `assertValidCacheTtl`: validates a TTL.

## Layers

- `CacheProvider` stores strings, applies millisecond TTLs, enumerates key prefixes, and clears its own storage scope.
- `CacheStore` validates keys, serializes JSON values, implements cache-aside loading, tracks hit/miss statistics, and maintains invalidation tags.
- `createMemoryCacheProvider` stores process-local entries with lazy TTL cleanup.
- `createRedisCacheProvider` namespaces keys and uses `SCAN` plus batched `UNLINK`; it never owns the Redis connection lifecycle.

## Usage

```ts
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";

const cache = createCacheStore(createMemoryCacheProvider(), { defaultTtlMs: 60_000 });
const user = await cache.getOrSet("user:42", loadUser, { tags: ["users"] });
await cache.invalidateTag("users");
```

For Redis, compose the connected client supplied by `redis-connector`.

```ts
import { createRedisCacheProvider } from "@gentlemans-stack/cache/redis-cache-provider";

const provider = createRedisCacheProvider(redisConnector.getConnection(), {
	namespace: "todo-service",
	scanCount: 100,
});
const cache = createCacheStore(provider, { defaultTtlMs: 60_000 });
```

Values must be JSON serializable. `undefined` is not cacheable; `null` is a valid cached value. Tag metadata receives the same TTL as its entry, and replacing or deleting an entry removes its previous tag indexes.

## oRPC middleware

`createCacheMiddleware` caches or invalidates a procedure's response based on its own contract
metadata. Attach it once at the root implementer and every procedure behaves according to its
own `cache`/`invalidatesCache` fields; a procedure with neither set passes through untouched.

```ts
import { createCacheMiddleware } from "@gentlemans-stack/cache/cache.middleware";

type AppContext = { cache: CacheStore; logger: RequestLogger /* ...rest of your RequestContext */ };

const cache = createCacheMiddleware<AppContext>();
const publicImplementer = implement(contract).$context<AppContext>().use(cache);
```

Declare the same metadata shape on the contract (`oc.$meta<{ cache?: readonly string[]; invalidatesCache?: readonly string[] }>({})`),
then per procedure.

```ts
const list = base.route({ ... }).meta({ cache: ["todo"] }).output(...);
const create = base.route({ ... }).meta({ invalidatesCache: ["todo"] }).input(...).output(...);
```

A cache key is derived from the procedure's path and input; invalidation only runs after the
handler succeeds.

A store that is down never fails the request. The failure is logged, a read counts as a miss, and a failed invalidation leaves
the old entry until its TTL ends.

## Commands

For contributors to the stack:

```bash
pnpm nx run cache:typecheck   # type-check the package
pnpm nx run cache:test        # run the Vitest suite
```
