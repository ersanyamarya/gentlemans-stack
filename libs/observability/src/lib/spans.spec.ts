import { SpanStatusCode } from "@opentelemetry/api";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createMetrics } from "./metrics";
import { setUpTestTracing } from "./test-tracing";
import { getTraceContext } from "./trace-context";
import { withSpan } from "./with-span";

const { exporter, provider } = setUpTestTracing();

beforeEach(() => exporter.reset());
afterAll(() => provider.shutdown());

describe("withSpan", () => {
	it("returns the result, tags the span and ends it", async () => {
		const result = await withSpan("todos.list", { "workspace.id": "w1" }, () => 42);

		expect(result).toBe(42);
		const [span] = exporter.getFinishedSpans();
		expect(span?.name).toBe("todos.list");
		expect(span?.attributes["workspace.id"]).toBe("w1");
		expect(span?.status.code).toBe(SpanStatusCode.UNSET);
	});

	it("records a throw as an error, rethrows it and still ends the span", async () => {
		await expect(
			withSpan("todos.fail", {}, () => {
				throw new Error("boom");
			})
		).rejects.toThrow("boom");

		const [span] = exporter.getFinishedSpans();
		expect(span?.status.code).toBe(SpanStatusCode.ERROR);
		expect(span?.events.map((event) => event.name)).toContain("exception");
	});
});

describe("getTraceContext", () => {
	it("returns the active span's ids", async () => {
		const seen = await withSpan("inside", {}, () => getTraceContext());

		const [span] = exporter.getFinishedSpans();
		expect(seen).toEqual({ spanId: span?.spanContext().spanId, traceId: span?.spanContext().traceId });
	});

	it("is undefined outside a span", () => {
		expect(getTraceContext()).toBeUndefined();
	});
});

describe("createMetrics", () => {
	it("hands out instruments that are safe to call without an SDK", () => {
		const metrics = createMetrics();

		expect(() => {
			metrics.authFailures.add(1);
			metrics.invitesAccepted.add(1);
		}).not.toThrow();
	});
});
