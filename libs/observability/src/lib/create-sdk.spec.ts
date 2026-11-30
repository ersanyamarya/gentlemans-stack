import { describe, expect, it } from "vitest";
import { loadObservabilityConfig } from "./config";
import { startObservability } from "./create-sdk";

describe("startObservability", () => {
	it("starts nothing when disabled", () => {
		expect(startObservability(loadObservabilityConfig({ OTEL_SDK_DISABLED: "true" }))).toBeUndefined();
	});
});
