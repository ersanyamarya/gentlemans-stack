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

	it("films harness journeys on a Mac window and offscreen", () => {
		const config = exampleConfig();
		const problems = checkAvailable({
			...config,
			devices: { offscreen: { kind: "offscreen" } as never, window: { kind: "mac-window" } as never },
			journeys: [{ name: "tour", outputs: [{ device: "window" }, { device: "offscreen" }] } as never],
		});
		expect(problems).toEqual([]);
	});

	it("accepts the Maestro driver on an iOS simulator, and films journeys on it", () => {
		const config = exampleConfig();
		const problems = checkAvailable({
			...config,
			devices: { iphone: { kind: "ios-simulator", simulator: "iphone" } },
			driver: "maestro",
			journeys: [{ name: "tour", outputs: [{ device: "iphone" }] } as never],
		});
		expect(problems).toEqual([]);
	});

	it("accepts Flutter and Maestro on an Android emulator, and films journeys on it", () => {
		const config = exampleConfig();
		for (const driver of ["flutter", "maestro"] as const) {
			const problems = checkAvailable({
				...config,
				devices: { phone: { kind: "android-emulator" } as never },
				driver,
				journeys: [{ name: "tour", outputs: [{ device: "phone" }] } as never],
			});
			expect(problems).toEqual([]);
		}
	});

	it("names a driver and device kind that are not available yet, and journeys nothing can film", () => {
		const config = exampleConfig();
		const problems = checkAvailable({
			...config,
			devices: { ...config.devices, phone: { kind: "apple-tv" } as never },
			driver: "appium" as never,
			journeys: [{ name: "tour", outputs: [] } as never],
		});
		expect(problems).toEqual([
			{ message: `driver "appium" is not available in capture ${TOOL_VERSION}`, path: "driver" },
			{ message: `device kind "apple-tv" is not available in capture ${TOOL_VERSION}`, path: "devices.phone.kind" },
			{
				message: `journeys are only filmed by driver "flutter" (iOS simulator, Android emulator, Mac window), driver "harness" (offscreen, Mac window), driver "maestro" (iOS simulator, Android emulator), driver "playwright" (browser), driver "vhs" (terminal) and driver "vscode" (browser) in capture ${TOOL_VERSION}`,
				path: "journeys[0]",
			},
		]);
	});
});
