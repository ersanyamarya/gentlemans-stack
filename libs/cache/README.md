# @gentlemans-stack/cache

Provider-agnostic JSON caching with in-memory and Redis adapters.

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

For Redis, compose the connected client supplied by `@gentlemans-stack/connectors/redis-connector`:

```ts
import { createRedisCacheProvider } from "@gentlemans-stack/cache/redis-cache-provider";

const provider = createRedisCacheProvider(redisConnector.getConnection(), {
	namespace: "todo-service",
	scanCount: 100,
});
const cache = createCacheStore(provider, { defaultTtlMs: 60_000 });
```

Values must be JSON serializable. `undefined` is not cacheable; `null` is a valid cached value. Tag metadata receives the same TTL as its entry, and replacing or deleting an entry removes its previous tag indexes.

## Commands

- `pnpm nx test cache`
- `pnpm nx typecheck cache`
- `pnpm nx build cache`
