import type { CaptureConfig, ConfigProblem } from "./config/index.ts";
import { TOOL_VERSION } from "./version.ts";

/** The drivers this version runs: Flutter (phase 2) and the harness (phase 1). */
const AVAILABLE_DRIVERS: readonly string[] = ["flutter", "harness"];
/** The device kinds this version captures: iOS simulators and this Mac (phase 2) and offscreen frames (phase 1). */
const AVAILABLE_KINDS: readonly string[] = ["ios-simulator", "mac-window", "offscreen"];

/** The device kinds a journey can be filmed on. */
const FILMED_KINDS: readonly string[] = ["ios-simulator", "mac-window"];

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
	// Journeys are filmed on iOS simulators and Mac windows so far.
	for (const [index, journey] of config.journeys.entries()) {
		const unfilmable = journey.outputs.some((output) => !FILMED_KINDS.includes(config.devices[output.device]?.kind ?? ""));
		if (config.driver !== "flutter" || unfilmable) {
			problems.push({
				message: `journeys are only filmed on iOS simulators and Mac windows by driver "flutter" in capture ${TOOL_VERSION}`,
				path: `journeys[${index}]`,
			});
		}
	}
	return problems;
};
