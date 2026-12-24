import type { ConnectorFactory, ConnectorInfo, HealthCheck } from "@gentlemans-stack/connector-factory";
import { context, propagation, SpanStatusCode, trace } from "@opentelemetry/api";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { z } from "zod";

const TRACER_NAME = "@gentlemans-stack/queue-connector";
/** A lost permission or connection makes BullMQ raise the same error in a tight loop. */
const ERROR_LOG_INTERVAL_MS = 60_000;
/** For a Redis that accepts the connection and never answers. */
const PRODUCER_TIMEOUT_MS = 1000;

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

	const logError = (error: Error & { code?: string }): void => {
		if (Date.now() - lastErrorLogAt < ERROR_LOG_INTERVAL_MS) {
			return;
		}
		lastErrorLogAt = Date.now();
		// A refused connection can have an empty message, but it has a code.
		logger.error({ error: error.message || error.code, message: "🚨 Queue error", name, status: "Error" });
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
				if (getConnections().producer.status !== "ready") {
					throw new Error("Redis is not connected");
				}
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
				const { consumer } = getConnections();
				const start = () => {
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
						{ connection: consumer, prefix }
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
				};
				if (consumer.status === "ready") {
					start();
				} else {
					// A BullMQ worker that starts while Redis is away gives up and never runs a job.
					consumer.once("ready", start);
				}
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
			const producer = new Redis(uri, { commandTimeout: PRODUCER_TIMEOUT_MS, lazyConnect: true, maxRetriesPerRequest: 1 });
			const consumer = new Redis(uri, { lazyConnect: true, maxRetriesPerRequest: null });
			producer.on("error", logError);
			consumer.on("error", logError);
			const reached = await Promise.allSettled([producer.connect(), consumer.connect()]);
			connections = { consumer, producer };
			if (reached.some(({ status }) => status === "rejected")) {
				// A Redis outage must not stop the service from starting: both connections keep trying, and the worker starts late.
				logger.warn({ message: "Redis is not reachable, starting without the queue", name, status: "Error" });
				return { healthCheck, name };
			}
			try {
				// BullMQ needs INFO; failing here is clearer than a worker that loops on the refusal.
				await producer.info();
			} catch (error: unknown) {
				connections = undefined;
				producer.disconnect();
				consumer.disconnect();
				throw error;
			}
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
			await Promise.all([producer, consumer].map((redis) => (redis.status === "ready" ? redis.quit() : redis.disconnect())));
			logger.info({ message: "Disconnected from the queue", name, status: "Disconnected" });
		},
		getConnection: () => {
			getConnections();
			return { createQueue };
		},
	};
};
