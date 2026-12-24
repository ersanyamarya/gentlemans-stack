import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { describe, expect, it } from "vitest";
import { collectorSignalUrl, DEFAULT_SAMPLE_RATIO, resolveSampleRatio } from "./web-config";
import { createOriginMatchers, createRedactingSpanProcessor, sanitizeMessage, stripUrl } from "./web-privacy";

const matches = (origins: string[], url: string) => createOriginMatchers(origins).some((matcher) => matcher.test(url));

describe("stripUrl", () => {
	it("removes query string, fragment and credentials", () => {
		expect(stripUrl("https://app.example.com/invite/accept?token=secret#frag")).toBe("https://app.example.com/invite/accept");
		expect(stripUrl("https://user:pass@app.example.com/x?y=1")).toBe("https://app.example.com/x");
		expect(stripUrl("/rpc/todos/list?cursor=abc")).toBe("/rpc/todos/list");
	});
});

describe("sanitizeMessage", () => {
	it("strips URLs inside the text and caps the length", () => {
		expect(sanitizeMessage("Failed to load https://a.test/x?token=secret now")).toBe("Failed to load https://a.test/x now");
		expect(sanitizeMessage("x".repeat(500))).toHaveLength(200);
	});
});

describe("createOriginMatchers", () => {
	const origins = ["http://localhost:33001", "https://api.example.com"];

	it("matches the listed origins with any path, query or fragment", () => {
		expect(matches(origins, "http://localhost:33001")).toBe(true);
		expect(matches(origins, "http://localhost:33001/rpc/workspaces/create")).toBe(true);
		expect(matches(origins, "https://api.example.com/api/auth?x=1")).toBe(true);
	});

	it("never matches a look-alike host, another port, another scheme or a third party", () => {
		expect(matches(origins, "https://api.example.com.evil.test/x")).toBe(false);
		expect(matches(origins, "https://api.example.com@evil.test/x")).toBe(false);
		expect(matches(origins, "http://localhost:30011/x")).toBe(false);
		expect(matches(origins, "http://api.example.com/x")).toBe(false);
		expect(matches(origins, "https://fonts.googleapis.com/css")).toBe(false);
	});

	it("skips invalid and opaque origins instead of throwing or matching everything", () => {
		expect(createOriginMatchers(["", "not a url", "data:text/plain,hi"])).toEqual([]);
		expect(matches(["not a url"], "https://anything.test/")).toBe(false);
	});

	it("accepts a full URL and uses only its origin", () => {
		expect(matches(["https://api.example.com/some/path?x=1"], "https://api.example.com/other")).toBe(true);
	});
});

describe("createRedactingSpanProcessor", () => {
	it("strips URL attributes and blanks query and fragment attributes before export", () => {
		const exporter = new InMemorySpanExporter();
		const provider = new TracerProvider({
			spanProcessors: [createRedactingSpanProcessor(), new SimpleSpanProcessor({ exporter })],
		});
		const span = provider.getTracer("spec").startSpan("GET", {
			attributes: {
				"http.url": "https://a.test/p?token=secret",
				"url.fragment": "secret",
				"url.full": "https://a.test/invite?token=secret#frag",
				"url.query": "token=secret",
			},
		});
		span.end();
		const [finished] = exporter.getFinishedSpans();
		expect(finished?.attributes).toMatchObject({
			"http.url": "https://a.test/p",
			"url.fragment": "",
			"url.full": "https://a.test/invite",
			"url.query": "",
		});
	});
});

describe("createRedactingSpanProcessor naming", () => {
	it("names a fetch span after its method and masked route", () => {
		const exporter = new InMemorySpanExporter();
		const provider = new TracerProvider({
			spanProcessors: [createRedactingSpanProcessor(), new SimpleSpanProcessor({ exporter })],
		});
		provider
			.getTracer("spec")
			.startSpan("POST", {
				attributes: { "http.request.method": "PATCH", "url.full": "http://a.test/workspaces/65f0a1b2c3d4e5f6a7b8c9d0?x=1" },
			})
			.end();
		expect(exporter.getFinishedSpans()[0]?.name).toBe("PATCH /workspaces/:id");
	});
});

describe("web config", () => {
	it("samples everything in development and the clamped ratio elsewhere", () => {
		expect(resolveSampleRatio({ dev: true, ratio: 0.01 })).toBe(1);
		expect(resolveSampleRatio({ dev: false })).toBe(DEFAULT_SAMPLE_RATIO);
		expect(resolveSampleRatio({ dev: false, ratio: Number.NaN })).toBe(DEFAULT_SAMPLE_RATIO);
		expect(resolveSampleRatio({ dev: false, ratio: 5 })).toBe(1);
		expect(resolveSampleRatio({ dev: false, ratio: -1 })).toBe(0);
		expect(resolveSampleRatio({ dev: false, ratio: 0.25 })).toBe(0.25);
	});

	it("builds the signal URL from the Collector base URL", () => {
		expect(collectorSignalUrl("http://localhost:4318/", "traces")).toBe("http://localhost:4318/v1/traces");
		expect(collectorSignalUrl("http://localhost:4318", "metrics")).toBe("http://localhost:4318/v1/metrics");
		expect(collectorSignalUrl("http://localhost:4318/", "logs")).toBe("http://localhost:4318/v1/logs");
	});
});
