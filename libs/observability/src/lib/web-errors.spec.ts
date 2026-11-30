// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setUpTestTracing } from "./test-tracing";
import { listenForBrowserErrors, MAX_ERRORS_PER_PAGE } from "./web-errors";

const { exporter } = setUpTestTracing();

describe("listenForBrowserErrors", () => {
	let stop: () => void;

	beforeAll(() => {
		exporter.reset();
	});

	afterEach(() => {
		stop();
		exporter.reset();
	});

	it("records an uncaught error as an exception event without stack or URL query", () => {
		stop = listenForBrowserErrors();
		const error = new TypeError("bad https://a.test/x?token=secret");
		window.dispatchEvent(new ErrorEvent("error", { error, message: error.message }));

		const [span] = exporter.getFinishedSpans();
		expect(span?.name).toBe("browser.error");
		expect(span?.events[0]).toMatchObject({
			attributes: { "exception.message": "bad https://a.test/x", "exception.type": "TypeError" },
			name: "exception",
		});
		expect(JSON.stringify(span?.events)).not.toContain("secret");
	});

	it("records unhandled rejections and stops after the per-page cap", () => {
		stop = listenForBrowserErrors();
		for (let index = 0; index < MAX_ERRORS_PER_PAGE + 5; index += 1) {
			const event = new Event("unhandledrejection") as PromiseRejectionEvent;
			Object.assign(event, { reason: "nope" });
			window.dispatchEvent(event);
		}
		expect(exporter.getFinishedSpans()).toHaveLength(MAX_ERRORS_PER_PAGE);
	});
});
