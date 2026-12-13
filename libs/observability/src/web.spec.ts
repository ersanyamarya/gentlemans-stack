// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { initWebObservability } from "./web";

const API = "http://api.test:3001";
const COLLECTOR = "http://collector.test:4318";
const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/u;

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
});
