import type { CaptureConfig, ConfigProblem } from "./config/index.ts";
import { TOOL_VERSION } from "./version.ts";

/** The drivers this version runs: Flutter (phase 2), the harness (phase 1), Playwright (phase 9), VHS (phase 10) Maestro (phase 11) and VS Code (phase 14). */
const AVAILABLE_DRIVERS: readonly string[] = ["flutter", "harness", "maestro", "playwright", "vhs", "vscode"];
/** The device kinds this version captures: browsers, iOS simulators, Android emulators, this Mac, terminals and frames. */
const AVAILABLE_KINDS: readonly string[] = ["android-emulator", "browser", "ios-simulator", "mac-window", "offscreen", "terminal"];

/** The device kinds each driver can film a journey on. */
const FILMED_KINDS: Readonly<Record<string, readonly string[]>> = {
	flutter: ["android-emulator", "ios-simulator", "mac-window"],
	harness: ["mac-window", "offscreen"],
	maestro: ["android-emulator", "ios-simulator"],
	playwright: ["browser"],
	vhs: ["terminal"],
	vscode: ["browser"],
};

/**
 * Features in the format (and implemented rules) that this version of the tool cannot run yet. They validate while
 * loading the file, then `check` and `run` name them, so a capture starts nothing it cannot finish.
 */
export const checkAvailable = (config: CaptureConfig): ConfigProblem[] => {
	const problems: ConfigProblem[] = [];
	if (!AVAILABLE_DRIVERS.includes(config.driver)) {
		problems.push({
			message: `driver "${config.driver}" is not available in capture ${TOOL_VERSION}`,
			path: "driver",
		});
	}
	for (const [name, device] of Object.entries(config.devices)) {
		if (!AVAILABLE_KINDS.includes(device.kind)) {
			problems.push({
				message: `device kind "${device.kind}" is not available in capture ${TOOL_VERSION}`,
				path: `devices.${name}.kind`,
			});
		}
	}
	const filmed = FILMED_KINDS[config.driver] ?? [];
	for (const [index, journey] of config.journeys.entries()) {
		if (filmed.length === 0 || journey.outputs.some((output) => !filmed.includes(config.devices[output.device]?.kind ?? ""))) {
			problems.push({
				message: `journeys are only filmed by driver "flutter" (iOS simulator, Android emulator, Mac window), driver "harness" (offscreen, Mac window), driver "maestro" (iOS simulator, Android emulator), driver "playwright" (browser), driver "vhs" (terminal) and driver "vscode" (browser) in capture ${TOOL_VERSION}`,
				path: `journeys[${index}]`,
			});
		}
	}
	return problems;
};
