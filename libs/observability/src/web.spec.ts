// @vitest-environment jsdom
import { metrics } from "@opentelemetry/api";
import { AggregationTemporalityPreference, OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import type { ResourceMetrics } from "@opentelemetry/sdk-metrics";
import { AggregationTemporality } from "@opentelemetry/sdk-metrics";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initWebObservability } from "./web";

const API = "http://api.test:3001";
const COLLECTOR = "http://collector.test:4318";
const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/u;

// Under Vitest the exporter resolves to its Node build, which a stubbed `fetch` never sees, so the test records what it is given.
const logExports = vi.hoisted(() => ({
	attributes: [] as Record<string, unknown>[],
	bodies: [] as unknown[],
	urls: [] as string[],
}));

vi.mock("@opentelemetry/exporter-logs-otlp-http", () => ({
	// A constructor that returns an object hands that object to `new`.
	OTLPLogExporter: vi.fn(function fakeExporter({ url }: { url: string }) {
		logExports.urls.push(url);
		return {
			export: (records: { attributes: Record<string, unknown>; body?: unknown }[], done: (result: { code: number }) => void) => {
				logExports.attributes.push(...records.map((record) => record.attributes));
				logExports.bodies.push(...records.map((record) => record.body));
				done({ code: 0 });
			},
			forceFlush: () => Promise.resolve(),
			shutdown: () => Promise.resolve(),
		};
	}),
}));

vi.mock("@opentelemetry/exporter-metrics-otlp-http", { spy: true });

const headersOf = (call: unknown[]): Headers => {
	const [input, init] = call as [RequestInfo | URL, RequestInit | undefined];
	return new Headers(input instanceof Request ? input.headers : init?.headers);
};

describe("initWebObservability", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("does nothing without a Collector URL", () => {
		expect(initWebObservability({ apiOrigins: [API], serviceName: "todo-ui" })).toBeUndefined();
		expect(initWebObservability({ apiOrigins: [API], collectorUrl: "", serviceName: "todo-ui" })).toBeUndefined();
	});

	it("does nothing for a Collector URL that is not a URL", () => {
		expect(initWebObservability({ apiOrigins: [API], collectorUrl: "not a url", serviceName: "todo-ui" })).toBeUndefined();
	});

	it("sends traceparent to the API origin only, never to a third party", async () => {
		const stub = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response("ok")));
		vi.stubGlobal("fetch", stub);
		window.fetch = stub as unknown as typeof window.fetch;
		const observability = initWebObservability({ apiOrigins: [API], collectorUrl: COLLECTOR, dev: true, serviceName: "todo-ui" });
		expect(observability).toBeDefined();

		await fetch(`${API}/rpc/workspaces/list?token=secret`);
		await fetch("https://fonts.googleapis.com/css?family=x");

		const [apiCall, thirdPartyCall] = stub.mock.calls.filter(([url]) => !String(url).startsWith(COLLECTOR));
		expect(apiCall && headersOf(apiCall).get("traceparent")).toMatch(TRACEPARENT);
		expect(thirdPartyCall && headersOf(thirdPartyCall).get("traceparent")).toBeNull();
		await observability?.shutdown();
	});

	it("exports an error even when trace sampling keeps nothing", async () => {
		const observability = initWebObservability({
			apiOrigins: [API],
			collectorUrl: COLLECTOR,
			sampleRatio: 0,
			serviceName: "todo-ui",
		});

		window.dispatchEvent(new ErrorEvent("error", { error: new Error("boom"), message: "boom" }));
		await observability?.shutdown();

		expect(logExports.urls).toContain(`${COLLECTOR}/v1/logs`);
		expect(logExports.bodies).toEqual(["Error: boom"]);
	});

	it("exports only new metric values, because every page load starts from zero", async () => {
		const observability = initWebObservability({ apiOrigins: [API], collectorUrl: COLLECTOR, serviceName: "todo-ui" });
		await observability?.shutdown();

		expect(OTLPMetricExporter).toHaveBeenLastCalledWith({
			temporalityPreference: AggregationTemporalityPreference.DELTA,
			url: `${COLLECTOR}/v1/metrics`,
		});
	});

	it("sends buffered errors as soon as the page is hidden", async () => {
		logExports.bodies.length = 0;
		const observability = initWebObservability({ apiOrigins: [API], collectorUrl: COLLECTOR, serviceName: "todo-ui" });
		window.dispatchEvent(new ErrorEvent("error", { error: new Error("closing"), message: "closing" }));

		window.dispatchEvent(new Event("pagehide"));

		// Well inside the one second the processor would otherwise wait.
		await vi.waitFor(() => expect(logExports.bodies).toEqual(["Error: closing"]), { interval: 5, timeout: 300 });
		await observability?.shutdown();
	});

	it("sends a metric recorded between pagehide and visibilitychange, as INP and CLS are", async () => {
		// An earlier test's provider is shut down but still registered.
		metrics.disable();
		const sent: string[][] = [];
		vi.mocked(OTLPMetricExporter).mockImplementationOnce(function fakeExporter() {
			return {
				export: (batch: ResourceMetrics, done: (result: { code: number }) => void) => {
					sent.push(batch.scopeMetrics.flatMap((scope) => scope.metrics.map((metric) => metric.descriptor.name)));
					done({ code: 0 });
				},
				forceFlush: () => Promise.resolve(),
				selectAggregationTemporality: () => AggregationTemporality.DELTA,
				shutdown: () => Promise.resolve(),
			} as unknown as OTLPMetricExporter;
		});
		const observability = initWebObservability({ apiOrigins: [API], collectorUrl: COLLECTOR, serviceName: "todo-ui" });
		const meter = metrics.getMeter("test");
		meter.createCounter("early").add(1);
		const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

		window.dispatchEvent(new Event("pagehide"));
		// A browser runs pending promises between the two events.
		await new Promise((resolve) => {
			setTimeout(resolve, 0);
		});
		meter.createCounter("late").add(1);
		document.dispatchEvent(new Event("visibilitychange"));

		await vi.waitFor(() => expect(sent).toEqual([["early", "late"]]), { interval: 5, timeout: 300 });
		await observability?.shutdown();
		visibility.mockRestore();
	});

	it("names the latest request's trace on an error, sampled or not", async () => {
		logExports.attributes.length = 0;
		const stub = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response("ok")));
		vi.stubGlobal("fetch", stub);
		window.fetch = stub as unknown as typeof window.fetch;
		const observability = initWebObservability({
			apiOrigins: [API],
			collectorUrl: COLLECTOR,
			sampleRatio: 0,
			serviceName: "todo-ui",
		});

		await fetch(`${API}/rpc/todo/list`);
		window.dispatchEvent(new ErrorEvent("error", { error: new Error("after a request"), message: "after a request" }));
		await observability?.shutdown();

		const [apiCall] = stub.mock.calls;
		const traceId = apiCall && headersOf(apiCall).get("traceparent")?.split("-")[1];
		expect(traceId).toBeTruthy();
		expect(logExports.attributes.at(-1)?.["browser.last_trace_id"]).toBe(traceId);
	});
});
