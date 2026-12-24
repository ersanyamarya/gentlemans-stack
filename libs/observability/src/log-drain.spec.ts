import type { WideEvent } from "evlog";
import { describe, expect, it, vi } from "vitest";
import { loadObservabilityConfig } from "./lib/config";
import { setUpTestTracing } from "./lib/test-tracing";
import { getTraceContext } from "./lib/trace-context";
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

	it("stamps a plain log on the way out, and keeps the ids of a request event", async () => {
		const sent: string[] = [];
		vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
			sent.push(String(init.body));
			return Promise.resolve(new Response("{}"));
		});
		const plugin = createObservabilityLogPlugin(enabled);
		const plain = { level: "info", service: "svc", timestamp: new Date().toISOString() } as WideEvent;
		const request = { ...plain, spanId: "1111111111111111", traceId: "22222222222222222222222222222222" } as WideEvent;

		// Read before the first await: the tests register no async context manager.
		const traceId = await withSpan("job", {}, async () => {
			const active = getTraceContext()?.traceId;
			const drained = [plugin?.drain?.({ event: plain }), plugin?.drain?.({ event: request })];
			await Promise.all(drained);
			return active;
		});

		expect(traceId).toBeDefined();
		expect(plain.traceId).toBe(traceId);
		expect(request.traceId).toBe("22222222222222222222222222222222");
		expect(sent.join("")).toContain(String(traceId));
		vi.unstubAllGlobals();
	});

	it("drains to the Collector", () => {
		expect(createObservabilityLogPlugin(enabled)?.drain).toBeTypeOf("function");
	});
});
