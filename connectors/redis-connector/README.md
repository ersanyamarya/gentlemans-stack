# redis-connector

Source-only ioredis connection adapter. `createRedisConnector(logger, config)` connects lazily after registering lifecycle handlers, exposes the connected Redis client, reports normalized health, and owns graceful shutdown.

A command fails at once while the connection is down, and after half a second when Redis does not answer, so a request never hangs on
Redis. A service also starts without Redis. The connection comes back by itself. To wait instead, pass `options: { commandTimeout, enableOfflineQueue: true }`.

## API

This package owns only the ioredis dependency set.

- `createRedisConnector` (config: `RedisConfig`): owns the Redis connection lifecycle.

## Commands

```bash
pnpm nx run redis-connector:typecheck   # type-check the package
pnpm nx run redis-connector:test        # run the Vitest suite
```
