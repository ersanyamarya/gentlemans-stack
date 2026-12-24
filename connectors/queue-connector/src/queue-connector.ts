import type { ConnectorFactory, ConnectorInfo, HealthCheck } from "@gentlemans-stack/connector-factory";
import { context, propagation, SpanStatusCode, trace } from "@opentelemetry/api";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { z } from "zod";

const TRACER_NAME = "@gentlemans-stack/queue-connector";
/** A lost permission or connection makes BullMQ raise the same error in a tight loop. */
const ERROR_LOG_INTERVAL_MS = 10_000;

export type QueueConfig = {
	name?: string;
	/** Start of every Redis key, so it can match the Redis user's allowed keys. */
	prefix: string;
	uri: string;
};

export type QueueDefinition<Data> = {
	/** Total tries, the first one included. */
	attempts: number;
	/** Wait before the first retry; it doubles after each one. */
	backoffMs: number;
	name: string;
	/** Checked when a job is added and again when it runs. */
	schema: z.ZodType<Data>;
};

export type JobInfo = {
	attempt: number;
	enqueuedAt: number;
};

export type JobFailure<Data> = JobInfo & {
	data: Data;
	error: Error;
	/** No retry follows. */
	final: boolean;
};

export type JobQueue<Data> = {
	add: (data: Data) => Promise<void>;
	/** Starts a worker in this process. */
	process: (handler: (data: Data, job: JobInfo) => Promise<void>, onFailed: (failure: JobFailure<Data>) => void) => void;
};

export type QueueConnection = {
	createQueue: <Data>(definition: QueueDefinition<Data>) => JobQueue<Data>;
};

type Payload<Data> = { data: Data; trace: Record<string, string> };

export const createQueueConnector: ConnectorFactory<QueueConfig, QueueConnection> = (logger, { name = "queue", prefix, uri }) => {
	let connections: { producer: Redis; consumer: Redis } | undefined;
	const workers: Worker[] = [];
	const queues: Queue[] = [];
	let lastErrorLogAt = 0;

	const logError = (error: Error): void => {
		if (Date.now() - lastErrorLogAt < ERROR_LOG_INTERVAL_MS) {
			return;
		}
		lastErrorLogAt = Date.now();
		logger.error({ error: error.message, message: "🚨 Queue error", name, status: "Error" });
	};

	const getConnections = () => {
		if (!connections) {
			throw new Error("Queue connector is not connected");
		}
		return connections;
	};

	const createQueue = <Data>({ attempts, backoffMs, name: queueName, schema }: QueueDefinition<Data>): JobQueue<Data> => {
		const queue = new Queue(queueName, { connection: getConnections().producer, prefix });
		queue.on("error", logError);
		queues.push(queue);

		return {
			add: async (data) => {
				const carrier: Record<string, string> = {};
				propagation.inject(context.active(), carrier);
				const payload: Payload<Data> = { data: schema.parse(data), trace: carrier };
				await queue.add(queueName, payload, {
					attempts,
					backoff: { delay: backoffMs, type: "exponential" },
					// Job data can hold secrets, such as a reset link, so nothing is kept once a job is over.
					removeOnComplete: true,
					removeOnFail: true,
				});
			},
			process: (handler, onFailed) => {
				const worker = new Worker<Payload<Data>>(
					queueName,
					(job) =>
						context.with(propagation.extract(context.active(), job.data.trace), () =>
							trace.getTracer(TRACER_NAME).startActiveSpan(`${queueName} process`, async (span) => {
								try {
									await handler(schema.parse(job.data.data), { attempt: job.attemptsMade + 1, enqueuedAt: job.timestamp });
								} catch (error) {
									// No recordException: an error message can quote the job's data.
									span.setStatus({ code: SpanStatusCode.ERROR });
									throw error;
								} finally {
									span.end();
								}
							})
						),
					{ connection: getConnections().consumer, prefix }
				);
				worker.on("error", logError);
				worker.on("failed", (job, error) => {
					if (job) {
						// The job's span has ended by now, so restore its trace for what the callback logs.
						context.with(propagation.extract(context.active(), job.data.trace), () =>
							onFailed({
								attempt: job.attemptsMade,
								data: job.data.data,
								enqueuedAt: job.timestamp,
								error,
								final: job.attemptsMade >= attempts,
							})
						);
					}
				});
				workers.push(worker);
			},
		};
	};

	const healthCheck = (): HealthCheck => {
		const connected = connections?.producer.status === "ready" && connections.consumer.status === "ready";
		return { connected, status: connected ? "connected" : "disconnected" };
	};

	return {
		connect: async (): Promise<ConnectorInfo> => {
			// The producer gives up quickly so a request's job fails visibly; a worker must wait for Redis to come back.
			const producer = new Redis(uri, { lazyConnect: true, maxRetriesPerRequest: 1 });
			const consumer = new Redis(uri, { lazyConnect: true, maxRetriesPerRequest: null });
			producer.on("error", logError);
			consumer.on("error", logError);
			try {
				await producer.connect();
				// BullMQ needs INFO; failing here is clearer than a worker that loops on the refusal.
				await producer.info();
				await consumer.connect();
			} catch (error: unknown) {
				producer.disconnect();
				consumer.disconnect();
				throw error;
			}
			connections = { consumer, producer };
			logger.info({ message: "Connected to the queue", name, status: "✅ Connected" });
			return { healthCheck, name };
		},
		disconnect: async () => {
			if (!connections) {
				return;
			}
			const { consumer, producer } = connections;
			// Workers first: close() waits for the jobs they are running.
			await Promise.all(workers.splice(0).map((worker) => worker.close()));
			await Promise.all(queues.splice(0).map((queue) => queue.close()));
			connections = undefined;
			await Promise.all([producer.quit(), consumer.quit()]);
			logger.info({ message: "Disconnected from the queue", name, status: "Disconnected" });
		},
		getConnection: () => {
			getConnections();
			return { createQueue };
		},
	};
};
