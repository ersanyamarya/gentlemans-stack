import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkAvailable } from "./availability.ts";
import { loadConfig } from "./config/index.ts";
import { TOOL_VERSION } from "./version.ts";

const example = path.resolve(import.meta.dirname, "../../examples/harness");

const exampleConfig = (): ReturnType<typeof loadConfig> => loadConfig(path.join(example, "capture.yaml"), example, "capture.yaml");

describe("checkAvailable", () => {
	it("accepts the example, which uses only what this version runs", () => {
		expect(checkAvailable(exampleConfig())).toEqual([]);
	});

	it("names a driver, device kind and journeys that are not available yet", () => {
		const config = exampleConfig();
		const problems = checkAvailable({
			...config,
			devices: { ...config.devices, phone: { kind: "ios-simulator" } as never },
			driver: "flutter",
			journeys: [{ name: "tour" } as never],
		});
		expect(problems).toEqual([
			{ message: `driver "flutter" is not available in capture ${TOOL_VERSION}`, path: "driver" },
			{ message: `device kind "ios-simulator" is not available in capture ${TOOL_VERSION}`, path: "devices.phone.kind" },
			{ message: `journeys are not available in capture ${TOOL_VERSION}`, path: "journeys" },
		]);
	});
});
