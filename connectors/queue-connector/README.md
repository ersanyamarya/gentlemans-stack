# queue-connector

Background jobs on Redis through BullMQ. No other package imports BullMQ.

## API

`createQueueConnector(logger, { name, prefix, uri })`. After `connect()`, `getConnection().createQueue(definition)` returns:

- `add(data)`: checks the data against the schema and queues it.
- `process(handler, onFailed)`: runs a worker in this process.

`disconnect()` waits for running jobs, then closes the connections.

## Behavior

- A failed job is retried up to `attempts` times, with the wait doubling from `backoffMs`.
- A job is deleted as soon as it completes or finally fails, because its data can hold secrets. Failures exist only in your logs.
- A job can run twice, for example after a worker dies mid-job.
- The request's trace continues into the job.

## Redis

- The user needs `+info` besides the usual commands, or `connect()` fails.
- Redis must not evict keys (`maxmemory-policy noeviction`, the default), or jobs are lost.

## Commands

- `pnpm nx typecheck queue-connector`
- `pnpm nx test queue-connector`
