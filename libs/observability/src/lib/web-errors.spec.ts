// @vitest-environment jsdom
import { logs, SeverityNumber } from "@opentelemetry/api";
import { InMemoryLogRecordExporter, LoggerProvider, SimpleLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ERROR_QUEUE_SCRIPT, getBrowserErrorQueue, reportBrowserError } from "./web-error-queue";
import { listenForBrowserErrors, MAX_ERRORS_PER_PAGE } from "./web-errors";

const exporter = new InMemoryLogRecordExporter();
logs.setGlobalLoggerProvider(new LoggerProvider({ processors: [new SimpleLogRecordProcessor({ exporter })] }));

const records = () => exporter.getFinishedLogRecords();

const reject = (reason: unknown) => window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));

describe("listenForBrowserErrors", () => {
	let stop: () => void = () => undefined;

	beforeEach(() => {
		getBrowserErrorQueue().items.length = 0;
	});

	afterEach(() => {
		stop();
		exporter.reset();
	});

	it("sends an uncaught error as an exception log record without stack or URL query", () => {
		stop = listenForBrowserErrors();
		const error = new TypeError("bad https://a.test/x?token=secret");
		window.dispatchEvent(new ErrorEvent("error", { error, message: error.message }));

		expect(records()).toHaveLength(1);
		expect(records()[0]).toMatchObject({
			attributes: { "error.kind": "error", "exception.message": "bad https://a.test/x", "exception.type": "TypeError" },
			body: "TypeError: bad https://a.test/x",
			eventName: "exception",
			severityNumber: SeverityNumber.ERROR,
		});
		expect(JSON.stringify(records()[0]?.attributes)).not.toContain("secret");
	});

	it("sends what was queued before it started", () => {
		reportBrowserError(new Error("early"), { kind: "render" });

		stop = listenForBrowserErrors();

		expect(records().map((record) => record.attributes["error.kind"])).toEqual(["render"]);
		expect(getBrowserErrorQueue().items).toEqual([]);
	});

	it("sends the same error object once", () => {
		stop = listenForBrowserErrors();
		const error = new Error("twice");

		reportBrowserError(error, { kind: "render" });
		window.dispatchEvent(new ErrorEvent("error", { error, message: error.message }));

		expect(records()).toHaveLength(1);
	});

	it("sends every report that has no error object to tell it apart", () => {
		stop = listenForBrowserErrors();

		for (const reason of [null, null, "same", "same"]) {
			// Called directly: a throw inside a window listener would not reach the test.
			expect(() => reportBrowserError(reason, { kind: "error" })).not.toThrow();
		}

		expect(records()).toHaveLength(4);
	});

	it("records unhandled rejections and stops after the per-page cap", () => {
		stop = listenForBrowserErrors();
		for (let index = 0; index < MAX_ERRORS_PER_PAGE + 5; index += 1) {
			reject("nope");
		}

		expect(records()).toHaveLength(MAX_ERRORS_PER_PAGE);
		expect(records()[0]?.body).toBe("string: nope");
	});

	it("stops sending once stopped", () => {
		listenForBrowserErrors()();

		reject("after");

		expect(records()).toHaveLength(0);
	});

	// Last: the script's listeners stay on the window.
	it("leaves listening to the inline script when the page has it", () => {
		new Function(ERROR_QUEUE_SCRIPT)();
		stop = listenForBrowserErrors();

		reject("once");

		expect(records()).toHaveLength(1);
	});
});
