# Connectors

Infrastructure connection factories with consistent startup, health-check, connection-access, and shutdown lifecycles.

## Public APIs

- `@gentlemans-stack/connectors/mongodb-connector` — Mongoose connection lifecycle.
- `@gentlemans-stack/connectors/redis-connector` — ioredis connection lifecycle with explicit startup and graceful shutdown.
- `@gentlemans-stack/connectors/smtp-email-connector` — SMTP email transport lifecycle.

The Redis connector accepts a `redis://` or `rediss://` URI plus `ioredis` options. It owns the Redis client connection; cache providers should receive the client from `getConnection()` and must not connect or disconnect it themselves.
