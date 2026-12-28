import type { CaptureConfig, ConfigProblem } from "./config/index.ts";
import { TOOL_VERSION } from "./version.ts";

/**
 * Features in the format (and implemented rules) that this version of the tool cannot run yet. They validate while
 * loading the file, then `check` and `run` name them, so a capture starts nothing it cannot finish.
 */
export const checkAvailable = (config: CaptureConfig): ConfigProblem[] => {
	const problems: ConfigProblem[] = [];
	if (config.driver !== "harness") {
		problems.push({
			message: `driver "${config.driver}" is not available in capture ${TOOL_VERSION}`,
			path: "driver",
		});
	}
	for (const [name, device] of Object.entries(config.devices)) {
		if (device.kind !== "offscreen") {
			problems.push({
				message: `device kind "${device.kind}" is not available in capture ${TOOL_VERSION}`,
				path: `devices.${name}.kind`,
			});
		}
	}
	if (config.journeys.length > 0) {
		problems.push({
			message: `journeys are not available in capture ${TOOL_VERSION}`,
			path: "journeys",
		});
	}
	return problems;
};
