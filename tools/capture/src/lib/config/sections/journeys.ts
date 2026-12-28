import { JOURNEY_KEYS, OUTPUT_KEYS } from "../constants.ts";
import type { Context } from "../context.ts";
import { isRecord, joinPath, typeMessage, usedTwiceMessage } from "../messages.ts";
import type { DeviceKind, JourneyConfig, JourneyOutput, Step, Theme } from "../types.ts";
import type { ScreenEnv } from "./screens.ts";
import { kindsOf } from "./screens.ts";
import type { StepScope } from "./steps.ts";
import { validateSteps } from "./steps.ts";
import { checkConfiguredTheme } from "./themes.ts";

export type JourneyEnv = ScreenEnv & { profileNames: readonly string[] };

type ParsedOutput = JourneyOutput;

/** SPEC 3.8: one output of a journey. Each of profile, device and theme is checked, and all problems are listed. */
const validateOutput = (
	ctx: Context,
	rawOutput: unknown,
	outputPath: string,
	env: JourneyEnv,
	seenProfiles: Set<string>
): ParsedOutput | undefined => {
	if (!isRecord(rawOutput)) {
		ctx.add(outputPath, typeMessage("a map", rawOutput));
		return undefined;
	}
	ctx.read.checkAllowedKeys(rawOutput, outputPath, OUTPUT_KEYS);
	const profile = ctx.read.readString(rawOutput.profile, joinPath(outputPath, "profile"), { required: true });
	const device = ctx.read.readString(rawOutput.device, joinPath(outputPath, "device"), { required: true });
	const theme = ctx.read.readString(rawOutput.theme, joinPath(outputPath, "theme"), { required: true });
	const profileOk = checkProfile(ctx, profile, joinPath(outputPath, "profile"), env, seenProfiles);
	const deviceOk = checkDevice(ctx, device, joinPath(outputPath, "device"), env);
	const themeValue =
		theme === undefined ? undefined : checkConfiguredTheme(ctx, theme, joinPath(outputPath, "theme"), env.configuredThemes);
	if (!(profileOk && deviceOk) || profile === undefined || device === undefined || themeValue === undefined) {
		return undefined;
	}
	return { device, profile, theme: themeValue as Theme };
};

/** The profile must exist and be used once in the journey. */
const checkProfile = (
	ctx: Context,
	profile: string | undefined,
	profilePath: string,
	env: JourneyEnv,
	seen: Set<string>
): boolean => {
	if (profile === undefined) {
		return false;
	}
	if (!env.profileNames.includes(profile)) {
		ctx.add(profilePath, `"${profile}" is not in profiles; use ${env.profileNames.join(", ")}`);
		return false;
	}
	if (seen.has(profile)) {
		ctx.add(profilePath, `profile "${profile}" is used twice in this journey; add a profile that extends it`);
		return false;
	}
	seen.add(profile);
	return true;
};

const checkDevice = (ctx: Context, device: string | undefined, devicePath: string, env: JourneyEnv): boolean => {
	if (device === undefined) {
		return false;
	}
	if (!env.deviceNames.includes(device)) {
		ctx.add(devicePath, `"${device}" is not in devices; use ${env.deviceNames.join(", ")}`);
		return false;
	}
	return true;
};

const validateOutputs = (ctx: Context, raw: unknown, journeyPath: string, env: JourneyEnv): JourneyOutput[] => {
	const outputsPath = joinPath(journeyPath, "outputs");
	if (raw === undefined) {
		ctx.add(outputsPath, "is required");
		return [];
	}
	if (!Array.isArray(raw)) {
		ctx.add(outputsPath, typeMessage("a list", raw));
		return [];
	}
	if (raw.length === 0) {
		ctx.add(outputsPath, "must not be empty");
		return [];
	}
	const seenProfiles = new Set<string>();
	const outputs: JourneyOutput[] = [];
	raw.forEach((rawOutput, index) => {
		const output = validateOutput(ctx, rawOutput, joinPath(outputsPath, index), env, seenProfiles);
		if (output !== undefined) {
			outputs.push(output);
		}
	});
	return outputs;
};

/** The first step must be `open`, and something must follow it. */
const checkOpenFirst = (ctx: Context, rawSteps: unknown[], stepsPath: string): void => {
	const [first] = rawSteps;
	const firstIsOpen = isRecord(first) && Object.keys(first).length === 1 && first.open !== undefined;
	if (!firstIsOpen) {
		ctx.add(stepsPath, "the first step must be open");
	} else if (rawSteps.length === 1) {
		ctx.add(stepsPath, "add a step after open");
	}
};

const validateJourneySteps = (
	ctx: Context,
	raw: unknown,
	journeyPath: string,
	env: JourneyEnv,
	outputs: readonly JourneyOutput[]
): Step[] => {
	const stepsPath = joinPath(journeyPath, "steps");
	if (raw === undefined) {
		ctx.add(stepsPath, "is required");
		return [];
	}
	if (!Array.isArray(raw)) {
		ctx.add(stepsPath, typeMessage("a list", raw));
		return [];
	}
	checkOpenFirst(ctx, raw, stepsPath);
	// The steps are checked against the kinds the outputs film; with no outputs, against every device.
	const outputNames = outputs.map((output) => output.device);
	const kinds: DeviceKind[] = kindsOf(outputNames.length > 0 ? outputNames : env.deviceNames, env.devices);
	const scope: StepScope = { ...ctx, harness: env.harness, kinds };
	return validateSteps(scope, raw, stepsPath, true) ?? [];
};

/** SPEC 3.8: one journey. */
const validateJourney = (
	ctx: Context,
	rawJourney: unknown,
	index: number,
	env: JourneyEnv,
	names: Map<string, string>
): JourneyConfig | undefined => {
	const journeyPath = joinPath("journeys", index);
	if (!isRecord(rawJourney)) {
		ctx.add(journeyPath, typeMessage("a map", rawJourney));
		return undefined;
	}
	ctx.read.checkAllowedKeys(rawJourney, journeyPath, JOURNEY_KEYS);
	const namePath = joinPath(journeyPath, "name");
	const name = ctx.read.readString(rawJourney.name, namePath, { name: true, required: true });
	if (name !== undefined) {
		const lower = name.toLowerCase();
		if (names.has(lower)) {
			ctx.add(namePath, usedTwiceMessage(name));
		} else {
			names.set(lower, name);
		}
	}
	const outputs = validateOutputs(ctx, rawJourney.outputs, journeyPath, env);
	const steps = validateJourneySteps(ctx, rawJourney.steps, journeyPath, env, outputs);
	return name === undefined ? undefined : { name, outputs, steps };
};

/** SPEC 3.8: `journeys`, a list of video tours. */
export const validateJourneys = (ctx: Context, raw: unknown, env: JourneyEnv): JourneyConfig[] => {
	if (raw === undefined) {
		return [];
	}
	if (!Array.isArray(raw)) {
		ctx.add("journeys", typeMessage("a list", raw));
		return [];
	}
	const names = new Map<string, string>();
	const journeys: JourneyConfig[] = [];
	raw.forEach((rawJourney, index) => {
		const journey = validateJourney(ctx, rawJourney, index, env, names);
		if (journey !== undefined) {
			journeys.push(journey);
		}
	});
	return journeys;
};
