import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createQueueConnector } from "./queue-connector.js";

type Handler = (...args: unknown[]) => unknown;

const mocks = vi.hoisted(() => {
	const redis: { quit: ReturnType<typeof vi.fn>; status: string; options: unknown }[] = [];
	return {
		add: vi.fn(),
		listeners: [] as { event: string; handler: Handler }[],
		queueArgs: [] as unknown[],
		spans: { end: vi.fn(), setStatus: vi.fn() },
		closed: [] as string[],
		connect: vi.fn(async () => undefined),
		info: vi.fn(async () => ""),
		redis,
		trace: { active: "active" as unknown },
		workers: [] as { handlers: Record<string, Handler>; options: unknown; run: Handler }[],
	};
});

// Plain functions that return their object work with `new`, like the classes they stand in for.
vi.mock("ioredis", () => ({
	Redis: function createRedisDouble(_uri: string, options: unknown) {
		const redis = {
			connect: mocks.connect,
			disconnect: vi.fn(() => mocks.closed.push("disconnect")),
			info: mocks.info,
			on: (event: string, handler: Handler) => {
				mocks.listeners.push({ event, handler });
			},
			once: (event: string, handler: Handler) => {
				mocks.listeners.push({ event, handler });
			},
			options,
			quit: vi.fn(async () => "OK"),
			status: "ready",
		};
		mocks.redis.push(redis);
		return redis;
	},
}));

vi.mock("bullmq", () => ({
	Queue: function createQueueDouble(name: string, options: unknown) {
		mocks.queueArgs.push([name, options]);
		return {
			add: mocks.add,
			close: vi.fn(async () => mocks.closed.push("queue")),
			on: (event: string, handler: Handler) => {
				mocks.listeners.push({ event, handler });
			},
		};
	},
	Worker: function createWorkerDouble(_name: string, run: Handler, options: unknown) {
		const handlers: Record<string, Handler> = {};
		const worker = {
			close: vi.fn(async () => mocks.closed.push("worker")),
			handlers,
			on: (event: string, handler: Handler) => {
				handlers[event] = handler;
			},
			options,
			run,
		};
		mocks.workers.push(worker);
		return worker;
	},
}));

vi.mock("@opentelemetry/api", () => ({
	context: {
		active: () => mocks.trace.active,
		with: (active: unknown, run: () => unknown) => {
			const outer = mocks.trace.active;
			mocks.trace.active = active;
			try {
				return run();
			} finally {
				mocks.trace.active = outer;
			}
		},
	},
	propagation: {
		extract: (_context: unknown, carrier: unknown) => carrier,
		inject: (_context: unknown, carrier: Record<string, string>) => {
			carrier.traceparent = "from-the-request";
		},
	},
	SpanStatusCode: { ERROR: 2 },
	trace: { getTracer: () => ({ startActiveSpan: (_name: string, run: (span: unknown) => unknown) => run(mocks.spans) }) },
}));

const logger = () => ({ error: vi.fn(), info: vi.fn(), warn: vi.fn() });

const setup = async () => {
	const log = logger();
	const connector = createQueueConnector(log as never, { prefix: "svc:queue", uri: "redis://x" });
	const info = await connector.connect();
	const queue = connector.getConnection().createQueue({
		attempts: 3,
		backoffMs: 100,
		name: "mail",
		schema: z.object({ to: z.string() }),
	});
	return { connector, info, log, queue };
};

describe("createQueueConnector", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.closed.length = 0;
		mocks.redis.length = 0;
		mocks.workers.length = 0;
		mocks.listeners.length = 0;
		mocks.queueArgs.length = 0;
	});

	it("adds a checked job that retries and leaves nothing behind", async () => {
		const { queue } = await setup();

		await queue.add({ to: "a" });

		expect(mocks.add).toHaveBeenCalledWith(
			"mail",
			{ data: { to: "a" }, trace: { traceparent: "from-the-request" } },
			{ attempts: 3, backoff: { delay: 100, type: "exponential" }, removeOnComplete: true, removeOnFail: true }
		);
		await expect(queue.add({ to: 1 } as never)).rejects.toThrow();
		expect(mocks.add).toHaveBeenCalledTimes(1);
		expect(mocks.queueArgs).toEqual([["mail", { connection: mocks.redis[0], prefix: "svc:queue" }]]);
	});

	it("runs a checked job with its attempt number", async () => {
		const { queue } = await setup();
		const handler = vi.fn(async () => undefined);
		queue.process(handler, vi.fn());

		await mocks.workers[0]?.run({ attemptsMade: 1, data: { data: { to: "a" }, trace: {} }, timestamp: 5 });

		expect(handler).toHaveBeenCalledWith({ to: "a" }, { attempt: 2, enqueuedAt: 5 });
		expect(mocks.workers[0]?.options).toMatchObject({ prefix: "svc:queue" });
		await expect(mocks.workers[0]?.run({ attemptsMade: 0, data: { data: {}, trace: {} } })).rejects.toThrow();
		handler.mockRejectedValueOnce(new Error("boom"));
		await expect(mocks.workers[0]?.run({ attemptsMade: 0, data: { data: { to: "a" }, trace: {} } })).rejects.toThrow("boom");
		expect(mocks.spans.setStatus).toHaveBeenLastCalledWith({ code: 2 });
		expect(mocks.spans.end).toHaveBeenCalledTimes(3);
	});

	it("reports a failure and says when no retry follows", async () => {
		const { queue } = await setup();
		const traces: unknown[] = [];
		const onFailed = vi.fn((_failure: unknown) => {
			traces.push(mocks.trace.active);
		});
		queue.process(vi.fn(), onFailed);
		const error = new Error("down");
		const requestTrace = { traceparent: "from-the-request" };
		const fail = (attemptsMade: number) =>
			mocks.workers[0]?.handlers.failed?.({ attemptsMade, data: { data: { to: "a" }, trace: requestTrace }, timestamp: 5 }, error);

		fail(2);
		fail(3);
		mocks.workers[0]?.handlers.failed?.(undefined, error);

		expect(traces).toEqual([requestTrace, requestTrace]);
		expect(onFailed.mock.calls.map(([failure]) => failure)).toEqual([
			{ attempt: 2, data: { to: "a" }, enqueuedAt: 5, error, final: false },
			{ attempt: 3, data: { to: "a" }, enqueuedAt: 5, error, final: true },
		]);
	});

	it("logs errors from the queue, the worker and both connections, once per interval", async () => {
		vi.useFakeTimers({ now: 100_000 });
		const { log, queue } = await setup();
		queue.process(vi.fn(), vi.fn());
		const errorListeners = mocks.listeners.filter(({ event }) => event === "error").map(({ handler }) => handler);
		const raise = [...errorListeners, (error: unknown) => mocks.workers[0]?.handlers.error?.(error)];

		expect(raise).toHaveLength(4);
		for (const listener of raise) {
			listener(new Error("NOPERM"));
			vi.advanceTimersByTime(60_000);
		}
		expect(log.error).toHaveBeenCalledTimes(4);
		expect(log.error).toHaveBeenLastCalledWith({ error: "NOPERM", message: "🚨 Queue error", name: "queue", status: "Error" });
		raise[0]?.(Object.assign(new Error("replaced"), { code: "ECONNREFUSED", message: "" }));
		expect(log.error).toHaveBeenLastCalledWith(expect.objectContaining({ error: "ECONNREFUSED" }));
		vi.advanceTimersByTime(59_999);
		raise[0]?.(new Error("NOPERM"));
		expect(log.error).toHaveBeenCalledTimes(5);
		vi.useRealTimers();
	});

	it("logs connecting and disconnecting", async () => {
		const { connector, info, log } = await setup();
		await connector.disconnect();

		expect(await info.healthCheck()).toEqual({ connected: false, status: "disconnected" });
		expect(log.info.mock.calls).toEqual([
			[{ message: "Connected to the queue", name: "queue", status: "✅ Connected" }],
			[{ message: "Disconnected from the queue", name: "queue", status: "Disconnected" }],
		]);
	});

	it("is unhealthy when either connection is down", async () => {
		for (const index of [0, 1]) {
			mocks.redis.length = 0;
			// biome-ignore lint/performance/noAwaitInLoops: each case needs its own connector
			const { info } = await setup();
			const connection = mocks.redis[index];
			if (connection) {
				connection.status = "reconnecting";
			}
			expect(await info.healthCheck()).toEqual({ connected: false, status: "disconnected" });
		}
	});

	it("only lets the producer give up on Redis, and reports health", async () => {
		const { info } = await setup();

		expect(mocks.redis.map(({ options }) => options)).toEqual([
			{ commandTimeout: 1000, lazyConnect: true, maxRetriesPerRequest: 1 },
			{ lazyConnect: true, maxRetriesPerRequest: null },
		]);
		expect(await info.healthCheck()).toEqual({ connected: true, status: "connected" });
		const [producer] = mocks.redis;
		if (producer) {
			producer.status = "reconnecting";
		}
		expect(await info.healthCheck()).toEqual({ connected: false, status: "disconnected" });
	});

	it("fails to connect when INFO is refused", async () => {
		mocks.info.mockRejectedValueOnce(new Error("NOPERM info"));
		const connector = createQueueConnector(logger() as never, { prefix: "p", uri: "redis://x" });

		await expect(connector.connect()).rejects.toThrow("NOPERM info");
		expect(mocks.closed).toEqual(["disconnect", "disconnect"]);
		expect(() => connector.getConnection()).toThrow("not connected");
	});

	it("starts without Redis, then refuses jobs until it is back", async () => {
		mocks.connect.mockRejectedValueOnce(new Error("ECONNREFUSED"));
		const { log, queue } = await setup();
		const [producer] = mocks.redis;

		expect(log.warn).toHaveBeenCalledWith({
			message: "Redis is not reachable, starting without the queue",
			name: "queue",
			status: "Error",
		});
		expect(mocks.info).not.toHaveBeenCalled();
		if (producer) {
			producer.status = "reconnecting";
		}
		await expect(queue.add({ to: "a" })).rejects.toThrow("Redis is not connected");
		if (producer) {
			producer.status = "ready";
		}
		await queue.add({ to: "a" });
		expect(mocks.add).toHaveBeenCalledOnce();
	});

	it("starts the worker only once Redis is there", async () => {
		const { queue } = await setup();
		const [, consumer] = mocks.redis;
		if (consumer) {
			consumer.status = "reconnecting";
		}

		queue.process(vi.fn(), vi.fn());
		expect(mocks.workers).toHaveLength(0);

		mocks.listeners.find(({ event }) => event === "ready")?.handler();
		expect(mocks.workers).toHaveLength(1);
	});

	it("does not wait for Redis to shut down", async () => {
		const { connector } = await setup();
		for (const redis of mocks.redis) {
			redis.status = "reconnecting";
		}

		await connector.disconnect();

		expect(mocks.closed).toEqual(["queue", "disconnect", "disconnect"]);
		expect(mocks.redis.some(({ quit }) => quit.mock.calls.length > 0)).toBe(false);
	});

	it("closes workers before queues and connections, once", async () => {
		const { connector, queue } = await setup();
		queue.process(vi.fn(), vi.fn());

		await connector.disconnect();
		await connector.disconnect();

		expect(mocks.closed).toEqual(["worker", "queue"]);
		expect(mocks.redis.every(({ quit }) => quit.mock.calls.length === 1)).toBe(true);
		expect(() => connector.getConnection()).toThrow("not connected");
	});
});
