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

	it("accepts the Flutter driver on an iOS simulator and on this Mac", () => {
		const config = exampleConfig();
		const problems = checkAvailable({
			...config,
			devices: { iphone: { kind: "ios-simulator", simulator: "iphone" }, macos: { kind: "mac-window", size: [1440, 900] } },
			driver: "flutter",
		});
		expect(problems).toEqual([]);
	});

	it("names a driver, device kind and journeys that are not available yet", () => {
		const config = exampleConfig();
		const problems = checkAvailable({
			...config,
			devices: { ...config.devices, phone: { kind: "android-emulator" } as never },
			driver: "maestro",
			journeys: [{ name: "tour", outputs: [] } as never],
		});
		expect(problems).toEqual([
			{ message: `driver "maestro" is not available in capture ${TOOL_VERSION}`, path: "driver" },
			{ message: `device kind "android-emulator" is not available in capture ${TOOL_VERSION}`, path: "devices.phone.kind" },
			{
				message: `journeys are only filmed by driver "flutter" (iOS simulator, Mac window), driver "harness" (offscreen), driver "playwright" (browser) and driver "vhs" (terminal) in capture ${TOOL_VERSION}`,
				path: "journeys[0]",
			},
		]);
	});
});
