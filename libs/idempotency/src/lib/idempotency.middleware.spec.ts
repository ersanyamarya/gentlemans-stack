import { call, os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import type { IdempotencyContext, IdempotencyMeta } from "./idempotency.middleware.js";
import { createIdempotencyMiddleware } from "./idempotency.middleware.js";
import type { IdempotencyStore } from "./idempotency-store.js";
import { createMemoryIdempotencyStore } from "./memory-idempotency-store.js";

type TestContext = IdempotencyContext & { userId: string };

type Options = { idempotent?: boolean; onStoreFailure?: "closed" | "open"; store?: IdempotencyStore };

const setup = ({ store = createMemoryIdempotencyStore(), idempotent = true, onStoreFailure }: Options = {}) => {
	const handler = vi.fn(async (input: unknown) => ({ call: handler.mock.calls.length, input }));
	const logger = { warn: vi.fn() };
	const procedure = os
		.$context<TestContext>()
		.$meta<IdempotencyMeta>({})
		.use(
			createIdempotencyMiddleware<TestContext>({
				createError: (refusal) => new Error(refusal),
				onStoreFailure,
				resolveSubject: (context) => context.userId,
				store,
			})
		)
		.meta({ idempotent })
		.handler(({ input }) => handler(input));
	const run = (input: unknown, key: string | undefined = "k1", userId = "u1") =>
		call(procedure, input, { context: { headers: { "idempotency-key": key }, logger, userId } });
	const runWithoutKey = () => call(procedure, {}, { context: { headers: {}, logger, userId: "u1" } });
	return { handler, logger, run, runWithoutKey };
};

describe("createIdempotencyMiddleware", () => {
	it("runs once and replays the first response, whatever the input's key order", async () => {
		const { handler, run } = setup();

		const first = await run({ a: 1, b: 2 });

		await expect(run({ b: 2, a: 1 })).resolves.toEqual(first);
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("runs every call without a key, and every call of a procedure that did not opt in", async () => {
		const keyless = setup();
		await keyless.runWithoutKey();
		await keyless.runWithoutKey();
		const plain = setup({ idempotent: false });
		await plain.run({});
		await plain.run({});

		expect(keyless.handler).toHaveBeenCalledTimes(2);
		expect(plain.handler).toHaveBeenCalledTimes(2);
	});

	it("keeps each subject's keys apart", async () => {
		const { handler, run } = setup();

		await run({}, "k1", "u1");
		await run({}, "k1", "u2");

		expect(handler).toHaveBeenCalledTimes(2);
	});

	it("refuses a key reused with a different input", async () => {
		const { run } = setup();
		await run({ title: "a" });

		await expect(run({ title: "b" })).rejects.toThrow("idempotency_key_reused");
	});

	it("refuses a repeat while the first call is still running", async () => {
		const { handler, run } = setup();
		let finish: () => void = () => undefined;
		handler.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = () => resolve({ call: 1, input: {} });
				})
		);
		const first = run({});
		await vi.waitFor(() => expect(handler).toHaveBeenCalled());

		await expect(run({})).rejects.toThrow("request_in_progress");
		finish();
		await first;
	});

	it("releases the key when the handler fails", async () => {
		const { handler, run } = setup();
		handler.mockRejectedValueOnce(new Error("boom"));

		await expect(run({})).rejects.toThrow("boom");
		await expect(run({})).resolves.toMatchObject({ call: 2 });
	});

	it("accepts a key of 255 characters and refuses an empty or longer one", async () => {
		const { run } = setup();

		await expect(run({}, "k".repeat(255))).resolves.toBeDefined();
		await expect(run({}, "k".repeat(256))).rejects.toThrow("idempotency_key_invalid");
		await expect(run({}, "")).rejects.toThrow("idempotency_key_invalid");
	});

	it("refuses the call when the store is down", async () => {
		const store: IdempotencyStore = { ...createMemoryIdempotencyStore(), claim: () => Promise.reject(new Error("down")) };
		const { handler, run } = setup({ store });

		await expect(run({})).rejects.toThrow("down");
		expect(handler).not.toHaveBeenCalled();
	});

	it("runs the call unprotected when the store is down and failures are open", async () => {
		const down = vi.fn(() => Promise.reject(new Error("down")));
		const store: IdempotencyStore = { claim: down, release: down, save: down };
		const { handler, logger, run } = setup({ onStoreFailure: "open", store });

		await expect(run({})).resolves.toMatchObject({ call: 1 });

		expect(handler).toHaveBeenCalledOnce();
		expect(down).toHaveBeenCalledOnce();
		expect(logger.warn).toHaveBeenCalledExactlyOnceWith("Idempotency store failed; running the call unprotected", {
			error: new Error("down"),
			path: "",
		});
	});

	it("returns the response when saving it fails, and logs that", async () => {
		const store: IdempotencyStore = { ...createMemoryIdempotencyStore(), save: () => Promise.reject(new Error("down")) };
		const { logger, run } = setup({ store });

		await expect(run({})).resolves.toMatchObject({ call: 1 });
		expect(logger.warn).toHaveBeenCalledWith("Could not save an idempotent response", { error: new Error("down"), path: "" });
	});

	it("keeps the handler's error when releasing fails too", async () => {
		const store: IdempotencyStore = { ...createMemoryIdempotencyStore(), release: () => Promise.reject(new Error("down")) };
		const { handler, run } = setup({ store });
		handler.mockRejectedValueOnce(new Error("boom"));

		await expect(run({})).rejects.toThrow("boom");
	});
});
