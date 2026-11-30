import type { WideEvent } from "evlog";
import { describe, expect, it } from "vitest";
import { loadObservabilityConfig } from "./lib/config";
import { setUpTestTracing } from "./lib/test-tracing";
import { withSpan } from "./lib/with-span";
import { createObservabilityLogPlugin } from "./log-drain";

const { exporter } = setUpTestTracing();
const enabled = loadObservabilityConfig({});

const enrichInside = async (name: string) => {
	const plugin = createObservabilityLogPlugin(enabled);
	const event = { level: "info", service: "svc", timestamp: new Date().toISOString() } as WideEvent;
	await withSpan(name, {}, async () => {
		await plugin?.enrich?.({ event });
	});
	return event;
};

describe("createObservabilityLogPlugin", () => {
	it("is off when the SDK is disabled", () => {
		expect(createObservabilityLogPlugin(loadObservabilityConfig({ OTEL_SDK_DISABLED: "true" }))).toBeUndefined();
	});

	it("stamps an event emitted inside a span with that span's ids", async () => {
		const event = await enrichInside("request");

		const [span] = exporter.getFinishedSpans();
		expect(event.traceId).toBe(span?.spanContext().traceId);
		expect(event.spanId).toBe(span?.spanContext().spanId);
	});

	it("leaves an event outside any span untouched", async () => {
		const event = { level: "info", service: "svc", timestamp: new Date().toISOString() } as WideEvent;

		await createObservabilityLogPlugin(enabled)?.enrich?.({ event });

		expect(event.traceId).toBeUndefined();
	});

	it("drains to the Collector", () => {
		expect(createObservabilityLogPlugin(enabled)?.drain).toBeTypeOf("function");
	});
});
