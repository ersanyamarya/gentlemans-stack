# @gentlemans-stack/redis-connector

Source-only ioredis connection adapter.

`createRedisConnector(logger, config)` connects lazily after registering lifecycle handlers,
exposes the connected Redis client, reports normalized health, and owns graceful shutdown. This
package owns only the ioredis dependency set.

## API

- `createRedisConnector` (config: `RedisConfig`): owns the Redis connection lifecycle.

## Commands

- `pnpm nx typecheck redis-connector`
- `pnpm nx test redis-connector`
