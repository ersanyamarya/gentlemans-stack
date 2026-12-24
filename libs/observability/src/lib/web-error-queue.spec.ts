// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ERROR_QUEUE_SCRIPT, getBrowserErrorQueue, MAX_ERRORS_PER_PAGE, reportBrowserError } from "./web-error-queue";

// Evaluated the way the browser runs an inline script.
const runScript = () => new Function(ERROR_QUEUE_SCRIPT)();

const throwError = (error: unknown, message = "boom") => window.dispatchEvent(new ErrorEvent("error", { error, message }));

const reject = (reason: unknown) => window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));

describe("the browser error queue", () => {
	// The script's listeners stay on the window, so every test reuses one queue and empties it.
	beforeEach(() => {
		runScript();
		const queue = getBrowserErrorQueue();
		queue.items.length = 0;
		queue.sink = undefined;
	});

	it("queues uncaught errors and rejections before anything has loaded", () => {
		const error = new Error("boom");

		throwError(error);
		reject("nope");

		expect(getBrowserErrorQueue().items).toEqual([
			{ kind: "error", reason: error },
			{ kind: "unhandledrejection", reason: "nope" },
		]);
	});

	it("keeps the message when the browser hides the error object", () => {
		throwError(null, "Script error.");

		expect(getBrowserErrorQueue().items).toEqual([{ kind: "error", reason: "Script error." }]);
	});

	it("listens once however often the script runs", () => {
		runScript();

		throwError(new Error("boom"));

		expect(getBrowserErrorQueue().items).toHaveLength(1);
	});

	it("stops at the cap, for the script and for a direct report", () => {
		for (let index = 0; index <= MAX_ERRORS_PER_PAGE; index += 1) {
			throwError(new Error(String(index)));
		}
		reportBrowserError(new Error("late"), { kind: "render" });

		expect(getBrowserErrorQueue().items).toHaveLength(MAX_ERRORS_PER_PAGE);
	});

	it("hands every error to the reporter once one is set", () => {
		const sink = vi.fn();
		getBrowserErrorQueue().sink = sink;
		const error = new Error("render");

		reportBrowserError(error, { kind: "render" });
		reject("later");

		expect(sink.mock.calls).toEqual([[{ kind: "render", reason: error }], [{ kind: "unhandledrejection", reason: "later" }]]);
		expect(getBrowserErrorQueue().items).toEqual([]);
	});
});

describe("reportBrowserError", () => {
	it("creates the queue when the inline script is not on the page", () => {
		vi.stubGlobal("window", {});

		reportBrowserError("first", { kind: "render" });

		expect(getBrowserErrorQueue()).toEqual({ items: [{ kind: "render", reason: "first" }] });
		vi.unstubAllGlobals();
	});

	it("does nothing on the server", () => {
		vi.stubGlobal("window", undefined);

		expect(() => reportBrowserError("on the server", { kind: "render" })).not.toThrow();
		vi.unstubAllGlobals();
	});
});
