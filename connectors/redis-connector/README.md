# redis-connector

Source-only ioredis connection adapter. `createRedisConnector(logger, config)` connects lazily after registering lifecycle handlers, exposes the connected Redis client, reports normalized health, and owns graceful shutdown.

A command fails at once while the connection is down, and after half a second when Redis does not answer, so a request never hangs on
Redis. A service also starts without Redis. The connection comes back by itself. To wait instead, pass `options: { commandTimeout, enableOfflineQueue: true }`.

## Install

```bash
pnpm add @gentlemans-stack/redis-connector evlog ioredis
```

Required peers: `ioredis` ^6.2.0, and `evlog` ^2.41.0 (a peer of `connector-factory`).

The stack packages are released together; upgrade them together.

## Example

```ts
import { createRedisConnector } from "@gentlemans-stack/redis-connector";
import { log } from "evlog";

const redis = createRedisConnector(log, { uri: "redis://localhost:6379" });
await redis.connect();
await redis.getConnection().set("greeting", "hello");
console.log(await redis.getConnection().get("greeting")); // "hello"
```

## API

This package owns only the ioredis dependency set.

- `createRedisConnector` (config: `RedisConfig`): owns the Redis connection lifecycle.

## Contributor commands

```bash
pnpm nx run redis-connector:typecheck   # type-check the package
pnpm nx run redis-connector:test        # run the Vitest suite
```
