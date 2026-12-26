import { createRequire } from "node:module";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { startNodeSdk } from "@opentelemetry/sdk-node";
import { describe, expect, it, vi } from "vitest";
import { loadObservabilityConfig } from "./config";
import { startObservability } from "./create-sdk";

const load = vi.hoisted(() => vi.fn());
vi.mock("node:module", () => ({ createRequire: vi.fn(() => load) }));
vi.mock("@opentelemetry/instrumentation-http", () => ({ HttpInstrumentation: vi.fn() }));
vi.mock("@opentelemetry/sdk-node", () => ({ startNodeSdk: vi.fn(() => ({ shutdown: vi.fn() })) }));

describe("startObservability", () => {
	it("starts nothing when disabled", () => {
		expect(startObservability(loadObservabilityConfig({ OTEL_SDK_DISABLED: "true" }))).toBeUndefined();
		expect(startNodeSdk).not.toHaveBeenCalled();
		expect(load).not.toHaveBeenCalled();
	});

	it("loads the service's own ioredis through require, so an ES module import of it is traced too", () => {
		process.argv[1] = "/service/dist/main.js";
		startObservability(loadObservabilityConfig({ OTEL_SDK_DISABLED: "false" }));

		expect(createRequire).toHaveBeenLastCalledWith("/service/dist/main.js");
		expect(load).toHaveBeenLastCalledWith("ioredis");
	});

	it("starts in a service without ioredis", () => {
		load.mockImplementationOnce(() => {
			throw new Error("Cannot find module 'ioredis'");
		});

		expect(startObservability(loadObservabilityConfig({ OTEL_SDK_DISABLED: "false" }))).toBeDefined();
	});

	it("hides the query string of incoming requests, and leaves outgoing ones alone", () => {
		startObservability(loadObservabilityConfig({ OTEL_SDK_DISABLED: "false" }));
		const requestHook = vi.mocked(HttpInstrumentation).mock.calls[0]?.[0]?.requestHook;
		const span = { setAttribute: vi.fn(), updateName: vi.fn() };

		requestHook?.(span as never, {} as never);
		expect(span.setAttribute).not.toHaveBeenCalled();

		requestHook?.(span as never, { method: "GET", url: "/verify?token=secret" } as never);
		expect(span.setAttribute).toHaveBeenCalledExactlyOnceWith("url.query", "[redacted]");
	});
});
