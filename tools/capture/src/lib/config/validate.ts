import { DRIVERS, TOP_KEYS } from "./constants.ts";
import type { Context } from "./context.ts";
import type { AddProblem } from "./messages.ts";
import { enumMessage, isRecord, typeMessage } from "./messages.ts";
import { createReader } from "./reader.ts";
import { isInside } from "./rules.ts";
import { validateDemo } from "./sections/demo.ts";
import { validateDevices } from "./sections/devices.ts";
import { validateHarness, validateMaestro, validatePlaywright, validateVscode } from "./sections/driver-blocks.ts";
import { validateJourneys } from "./sections/journeys.ts";
import { profileNames } from "./sections/profile-rules.ts";
import { validateProfiles } from "./sections/profiles.ts";
import type { ScreenEnv } from "./sections/screens.ts";
import { validateScreens } from "./sections/screens.ts";
import { validateThemes } from "./sections/themes.ts";
import { validateTimeouts } from "./sections/timeouts.ts";
import type { CaptureConfig, ConfigProblem, ConfigResult, Driver } from "./types.ts";

const readVersion = (add: AddProblem, value: unknown): 1 | undefined => {
	if (value === undefined) {
		add("version", "is required");
		return undefined;
	}
	if (typeof value !== "number" || !Number.isInteger(value)) {
		add("version", typeMessage("a whole number", value));
		return undefined;
	}
	if (value !== 1) {
		add("version", `version ${value} is not supported; this tool reads version 1`);
		return undefined;
	}
	return 1;
};

const readDriver = (add: AddProblem, value: unknown): Driver | undefined => {
	if (value === undefined) {
		add("driver", "is required");
		return undefined;
	}
	if (typeof value !== "string") {
		add("driver", typeMessage("a string", value));
		return undefined;
	}
	if (!(DRIVERS as readonly string[]).includes(value)) {
		add("driver", enumMessage(DRIVERS, value));
		return undefined;
	}
	return value as Driver;
};

/** SPEC 3.2: `output`, a folder inside the project root. The default is `dist/<app>`. */
const readOutput = (ctx: Context, value: unknown, app: string | undefined): string => {
	const fallback = app === undefined ? "dist/app" : `dist/${app}`;
	if (value === undefined) {
		return fallback;
	}
	const given = ctx.read.readString(value, "output", { nonEmpty: true });
	if (given === undefined) {
		return fallback;
	}
	if (isInside(ctx.root, given, false)) {
		return given;
	}
	ctx.add("output", `"${given}" must be a folder inside the project root`);
	return fallback;
};

/**
 * Validates a parsed capture.yaml. Every problem in the file is listed, not only the first one. The config is
 * returned only when there are no problems at all.
 */
export const validateCapture = (raw: unknown, root: string): ConfigResult => {
	const problems: ConfigProblem[] = [];
	const add: AddProblem = (pathText, message) => {
		problems.push({ message, path: pathText });
	};
	if (!isRecord(raw)) {
		add("", typeMessage("a map", raw));
		return { config: null, problems };
	}
	const read = createReader(add);
	read.checkAllowedKeys(raw, "", TOP_KEYS);
	const version = readVersion(add, raw.version);
	const app = read.readString(raw.app, "app", { name: true, required: true });
	const driver = readDriver(add, raw.driver);
	const ctx: Context = { add, driver, read, root };
	const output = readOutput(ctx, raw.output, app);
	const harness = validateHarness(ctx, raw.harness);
	const playwright = validatePlaywright(ctx, raw.playwright);
	if (playwright !== undefined) {
		ctx.playwright = playwright;
	}
	const maestro = validateMaestro(ctx, raw.maestro);
	const vscode = validateVscode(ctx, raw.vscode);
	const timeouts = validateTimeouts(ctx, raw.timeouts);
	const devices = validateDevices(ctx, raw.devices);
	const themes = validateThemes(ctx, raw.themes);
	const demo = validateDemo(ctx, raw.demo);
	const profiles = validateProfiles(ctx, raw.profiles);
	const env: ScreenEnv = {
		configuredThemes: themes,
		deviceNames: Object.keys(devices),
		devices,
		harness,
	};
	const screens = validateScreens(ctx, raw.screens, env);
	const journeys = validateJourneys(ctx, raw.journeys, { ...env, profileNames: profileNames(profiles) });
	if (screens.length === 0 && journeys.length === 0) {
		add("", "name at least one screen or journey");
	}
	const missingDriverBlock =
		(driver === "harness" && harness === undefined) ||
		(driver === "playwright" && playwright === undefined) ||
		(driver === "maestro" && maestro === undefined) ||
		(driver === "vscode" && vscode === undefined);
	if (
		problems.length > 0 ||
		version === undefined ||
		app === undefined ||
		driver === undefined ||
		demo === undefined ||
		missingDriverBlock
	) {
		return { config: null, problems };
	}
	const config: CaptureConfig = {
		app,
		demo,
		devices,
		driver,
		...(harness === undefined ? {} : { harness }),
		journeys,
		...(maestro === undefined ? {} : { maestro }),
		output,
		...(playwright === undefined ? {} : { playwright }),
		profiles,
		screens,
		themes,
		timeouts,
		version,
		...(vscode === undefined ? {} : { vscode }),
	};
	return { config, problems };
};
