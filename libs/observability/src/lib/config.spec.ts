import { describe, expect, it } from "vitest";
import { loadObservabilityConfig } from "./config";

describe("loadObservabilityConfig", () => {
	it("defaults to a local, enabled setup", () => {
		expect(loadObservabilityConfig({})).toEqual({
			deployEnv: "local",
			enabled: true,
			otlpEndpoint: "http://localhost:4318",
			serviceName: "unknown-service",
			serviceVersion: "0.0.0",
		});
	});

	it("reads the standard variables", () => {
		expect(
			loadObservabilityConfig({
				DEPLOY_ENV: "prod",
				OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318",
				OTEL_SERVICE_NAME: "iam-service",
				SERVICE_VERSION: "1.2.3",
			})
		).toEqual({
			deployEnv: "prod",
			enabled: true,
			otlpEndpoint: "http://collector:4318",
			serviceName: "iam-service",
			serviceVersion: "1.2.3",
		});
	});

	it("lets OTEL_SERVICE_NAME beat the service's in-code default", () => {
		expect(loadObservabilityConfig({}, { serviceName: "iam-service" }).serviceName).toBe("iam-service");
		expect(loadObservabilityConfig({ OTEL_SERVICE_NAME: "custom" }, { serviceName: "iam-service" }).serviceName).toBe("custom");
	});

	it("is disabled by OTEL_SDK_DISABLED=true only", () => {
		expect(loadObservabilityConfig({ OTEL_SDK_DISABLED: "true" }).enabled).toBe(false);
		expect(loadObservabilityConfig({ OTEL_SDK_DISABLED: "false" }).enabled).toBe(true);
	});
});
