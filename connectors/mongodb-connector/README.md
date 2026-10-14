# @gentlemans-stack/mongodb-connector

Source-only Mongoose connection adapter.

`createMongoDBConnector(logger, config)` opens and closes a Mongoose `Connection`, exposes it to
domain repositories, and reports normalized connection health. This package owns only the
MongoDB/Mongoose dependency set.

`createMongoRateLimitProvider(connection, { now })` (`@gentlemans-stack/mongodb-connector/mongo-rate-limit-provider`) is the
MongoDB store for `@gentlemans-stack/rate-limit`. Each hit is one atomic `findOneAndUpdate`, and a TTL index on `expiresAt`
removes old windows. Call `ensureRateLimitIndexes(connection)` at startup so the TTL index exists before traffic arrives.

## Commands

- `pnpm nx typecheck mongodb-connector`
- `pnpm nx test mongodb-connector`
