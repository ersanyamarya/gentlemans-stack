import type { ServerType } from "@hono/node-server";
import type { Log } from "evlog";
import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gracefulShutdown } from "./index";

const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() } as unknown as Log;

describe("gracefulShutdown", () => {
	const handlers = {} as Record<"SIGINT" | "SIGTERM", () => Promise<void>>;
	let exit: Mock;
	let close: Mock;

	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers();
		vi.spyOn(process, "on").mockImplementation((signal, handler) => {
			handlers[signal as keyof typeof handlers] = handler as () => Promise<void>;
			return process;
		});
		exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never) as unknown as Mock;
		close = vi.fn((done: (error?: Error) => void) => done());
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	const register = (onShutdown?: () => Promise<void>) => gracefulShutdown({ close } as unknown as ServerType, logger, onShutdown);

	it.each(["SIGINT", "SIGTERM"] as const)("waits for the cleanup before exiting on %s", async (signal) => {
		let finishCleanup: () => void = vi.fn();
		register(
			() =>
				new Promise<void>((resolve) => {
					finishCleanup = resolve;
				})
		);

		const done = handlers[signal]();
		await vi.advanceTimersByTimeAsync(100);
		expect(exit).not.toHaveBeenCalled();

		finishCleanup();
		await done;
		expect(exit).toHaveBeenCalledExactlyOnceWith(0);
		expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({ reason: `received${signal}` }));
	});

	it("exits 0 when there is nothing to clean up", async () => {
		register();

		await handlers.SIGTERM();

		expect(close).toHaveBeenCalledOnce();
		expect(exit).toHaveBeenCalledExactlyOnceWith(0);
	});

	it("lets open requests finish before the cleanup on SIGTERM only", async () => {
		close = vi.fn();
		const onShutdown = vi.fn(() => Promise.resolve());
		register(onShutdown);

		handlers.SIGTERM();
		await vi.advanceTimersByTimeAsync(100);

		expect(onShutdown).not.toHaveBeenCalled();
	});

	it("does not wait for open requests on SIGINT", async () => {
		close = vi.fn();
		const onShutdown = vi.fn(() => Promise.resolve());
		register(onShutdown);

		await handlers.SIGINT();

		expect(onShutdown).toHaveBeenCalledOnce();
		expect(exit).toHaveBeenCalledExactlyOnceWith(0);
	});

	it("warns and still cleans up when the server was not running on SIGINT", async () => {
		close = vi.fn((done: (error?: Error) => void) => done(new Error("not listening")));
		register();

		await handlers.SIGINT();

		expect(logger.warn).toHaveBeenCalledWith(
			expect.objectContaining({ error: expect.objectContaining({ message: "not listening" }) })
		);
		expect(exit).toHaveBeenCalledExactlyOnceWith(0);
	});

	it("ignores a second signal", async () => {
		const onShutdown = vi.fn(() => Promise.resolve());
		register(onShutdown);

		await Promise.all([handlers.SIGTERM(), handlers.SIGINT()]);

		expect(onShutdown).toHaveBeenCalledOnce();
	});

	it("exits 1 when the cleanup throws", async () => {
		register(() => Promise.reject(new Error("disconnect failed")));

		await handlers.SIGTERM();

		expect(exit.mock.calls[0]).toEqual([1]);
		expect(logger.error).toHaveBeenCalledWith(
			expect.objectContaining({ error: expect.objectContaining({ message: "disconnect failed" }) })
		);
	});

	it("exits 1 when the server does not close cleanly", async () => {
		close = vi.fn((done: (error?: Error) => void) => done(new Error("not listening")));
		register();

		await handlers.SIGTERM();

		expect(exit.mock.calls[0]).toEqual([1]);
	});

	it("gives up after 8 seconds", async () => {
		register(() => new Promise<void>(vi.fn()));

		handlers.SIGTERM();
		await vi.advanceTimersByTimeAsync(7999);
		expect(exit).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(1);
		expect(exit).toHaveBeenCalledExactlyOnceWith(1);
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ reason: "shutdownTimeout" }));
	});

	it("clears the deadline once the cleanup is done", async () => {
		register();

		await handlers.SIGTERM();

		expect(vi.getTimerCount()).toBe(0);
	});
});
