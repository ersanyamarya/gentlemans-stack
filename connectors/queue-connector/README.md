# queue-connector

Background jobs on Redis through BullMQ. No other package imports BullMQ.

## Install

```bash
pnpm add @gentlemans-stack/queue-connector @opentelemetry/api bullmq evlog ioredis zod
```

Required peers: `@opentelemetry/api` ^1.10.0, `bullmq` ^6.9.1, `evlog` ^2.41.0 (a peer of `connector-factory`), `ioredis` ^6.2.0 and `zod` ^4.6.7.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createQueueConnector } from "@gentlemans-stack/queue-connector";
import { log } from "evlog";
import { z } from "zod";

const queues = createQueueConnector(log, { prefix: "my-service", uri: "redis://localhost:6379" });
await queues.connect();

const emails = queues.getConnection().createQueue({
	attempts: 3,
	backoffMs: 1000,
	name: "emails",
	schema: z.object({ to: z.string() }),
});

await emails.add({ to: "ada@example.com" });
emails.process(
	async (data) => console.log("sending to", data.to),
	(failure) => console.error(failure.error)
);
```

## API

`createQueueConnector(logger, { name, prefix, uri })`. After `connect()`, `getConnection().createQueue(definition)` returns:

- `add(data)`: checks the data against the schema and queues it.
- `process(handler, onFailed)`: runs a worker in this process.

`disconnect()` waits for running jobs, then closes the connections.

## Behavior

- A service starts without Redis. The worker starts when Redis is there, and `add` throws until then, so the caller can fall back.
  After an outage the worker can take 15 seconds to pick up jobs again.
- An `add` that timed out can still run its job once Redis answers, so a job must be safe to run twice.
- A failed job is retried up to `attempts` times, with the wait doubling from `backoffMs`.
- A job is deleted as soon as it completes or finally fails, because its data can hold secrets. Failures exist only in your logs.
- A job can run twice, for example after a worker dies mid-job.
- The request's trace continues into the job.

## Redis

- The user needs `+info` besides the usual commands, or `connect()` fails.
- Redis must not evict keys (`maxmemory-policy noeviction`, the default), or jobs are lost.

## Contributor commands

- `pnpm nx typecheck queue-connector`
- `pnpm nx test queue-connector`
