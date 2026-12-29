# mongodb-connector

Source-only Mongoose connection adapter. `createMongoDBConnector(logger, config)` opens and closes a Mongoose `Connection`, exposes it to domain repositories, and reports normalized connection health.

## Install

```bash
pnpm add @gentlemans-stack/mongodb-connector evlog mongoose
```

Required peers: `mongoose` ^9.13.6, and `evlog` ^2.41.0 (a peer of `connector-factory`, which this package depends on).

The stack packages are released together; upgrade them together.

## Example

```ts
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import { log } from "evlog";

const mongo = createMongoDBConnector(log, { uri: "mongodb://localhost:27017/app" });
const info = await mongo.connect();
console.log(await info.healthCheck());
await mongo.disconnect();
```

## API

This package owns only the MongoDB/Mongoose dependency set.

- `createMongoDBConnector` (config: `MongoDBConfig`): owns the MongoDB connection lifecycle.
- `./migrations`: `runMigrations`, `migrateDatabase`; types `Migration`, `MigrationContext`, `MigrationDb`, `MigrationResult`, `RunMigrationsParams`.
- `./record-version`: `matchVersion(version)`, the filter part for an edit made on one version of a record.
- `./transaction`: `createRunInTransaction` (type `RunInTransaction`).
- `./mongo-rate-limit-provider`: `createMongoRateLimitProvider` (config: `MongoRateLimitProviderConfig`), `ensureRateLimitIndexes`, `getRateLimitModel`; types `RateLimitDocument`, `RateLimitMongooseModel`.

### Rate-limit provider

`createMongoRateLimitProvider(connection, { now })` (`@gentlemans-stack/mongodb-connector/mongo-rate-limit-provider`) is the
MongoDB store for `rate-limit`. Each hit is one atomic `findOneAndUpdate`, and a TTL index on `expiresAt`
removes old windows. Call `ensureRateLimitIndexes(connection)` at startup so the TTL index exists before traffic arrives.

### Transactions

`createRunInTransaction(connection)` (`@gentlemans-stack/mongodb-connector/transaction`) returns `runInTransaction(work)`, which runs `work(dbSession)` in
one `session.withTransaction`: pass `dbSession` to every write that must commit or roll back together. `work` can run again on a
transient error, so write only through `dbSession`. Transactions need a replica set; on a standalone database it throws an error
saying so and writes nothing. Tests use `MongoMemoryReplSet`. Local infra (`LOCAL_INFRA`) runs MongoDB as a single-node replica set, so transactions work from the host too.

### Migrations

`migrateDatabase({ databaseName, dryRun, logger, migrations, scope, uri })` (`@gentlemans-stack/mongodb-connector/migrations`) connects,
runs the steps of `migrations` that the database has no record of, in the list's order, and disconnects. `runMigrations` does the same on
an open connection. Call it from a deploy step of its own, before the new version takes traffic, never when a service starts.

- A step is `{ id, up({ db, signal }) }`. Add new ones at the end; never change or remove one that has run.
- **A step must be safe to run again.** Each finished step is recorded in the collection `migrations`; after a crash or a failure, the next
  run repeats the unfinished step from its start. The old version of the service still runs meanwhile, so it must cope with both forms.
- One run at a time per `scope` (the service's name), through a lock in `migration_locks`. A second run waits up to `waitMs` (10 minutes),
  then finds the work done. A live run renews the lock; a crashed one holds it for up to `lockTtlMs` (one minute).
- `signal` aborts when the lock is lost. A step that works in batches calls `signal.throwIfAborted()` between them.
- `dryRun: true` returns the open steps as `pending` and writes nothing. There is no way back down: undo a step with a new one.

## Contributor commands

```bash
pnpm nx run mongodb-connector:typecheck   # type-check the package
pnpm nx run mongodb-connector:test        # run the Vitest suite
```
