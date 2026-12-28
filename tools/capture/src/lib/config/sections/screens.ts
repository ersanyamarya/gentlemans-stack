import { SCREEN_KEYS } from "../constants.ts";
import type { Context } from "../context.ts";
import { isRecord, joinPath, typeMessage, usedTwiceMessage } from "../messages.ts";
import { openProblem } from "../rules.ts";
import type { DeviceConfig, DeviceKind, HarnessConfig, ScreenConfig, Theme } from "../types.ts";
import type { StepScope } from "./steps.ts";
import { validateSteps } from "./steps.ts";
import { readScreenThemes } from "./themes.ts";

/** What a screen may refer to: the devices and themes of the file, and the harness that runs it. */
export type ScreenEnv = {
	configuredThemes: readonly Theme[];
	deviceNames: readonly string[];
	devices: Readonly<Record<string, DeviceConfig>>;
	harness: HarnessConfig | undefined;
};

type ParsedScreen = { config: ScreenConfig; sameAsNames: string[]; sameAsPath: string };

/** Distinct device kinds of the given devices, in the order they are listed. */
export const kindsOf = (names: readonly string[], devices: Readonly<Record<string, DeviceConfig>>): DeviceKind[] => {
	const kinds: DeviceKind[] = [];
	for (const name of names) {
		const kind = devices[name]?.kind;
		if (kind !== undefined && !kinds.includes(kind)) {
			kinds.push(kind);
		}
	}
	return kinds;
};

/** `devices` of a screen: default every device; each name must be one of them. */
const readScreenDevices = (ctx: Context, raw: unknown, screenPath: string, deviceNames: readonly string[]): string[] => {
	const devicesPath = joinPath(screenPath, "devices");
	if (raw === undefined) {
		return [...deviceNames];
	}
	const list = ctx.read.readStringList(raw, devicesPath, { nonEmpty: true });
	if (list === undefined) {
		return [...deviceNames];
	}
	let ok = true;
	list.forEach((deviceName, index) => {
		if (!deviceNames.includes(deviceName)) {
			ctx.add(joinPath(devicesPath, index), `"${deviceName}" is not in devices; use ${deviceNames.join(", ")}`);
			ok = false;
		}
	});
	return ok ? list : [...deviceNames];
};

/** `name` is a file name: valid, and used once without regard to case. Returns undefined when it is not usable. */
const readScreenName = (ctx: Context, raw: unknown, screenPath: string, names: Map<string, string>): string | undefined => {
	const namePath = joinPath(screenPath, "name");
	const name = ctx.read.readString(raw, namePath, { name: true, required: true });
	if (name === undefined) {
		return undefined;
	}
	const lower = name.toLowerCase();
	if (names.has(lower)) {
		ctx.add(namePath, usedTwiceMessage(name));
		return undefined;
	}
	names.set(lower, name);
	return name;
};

const readScreenOpen = (ctx: Context, raw: unknown, screenPath: string): string | undefined => {
	const openPath = joinPath(screenPath, "open");
	const open = ctx.read.readString(raw, openPath, { required: true });
	const problem =
		open !== undefined && (ctx.driver === "flutter" || ctx.driver === "playwright") ? openProblem(open, ctx.playwright) : undefined;
	if (problem !== undefined) {
		ctx.add(openPath, problem);
	}
	return open;
};

/** SPEC 3.7: one screen. Returns undefined when a required key is missing or wrong. */
const validateScreen = (
	ctx: Context,
	rawScreen: unknown,
	index: number,
	env: ScreenEnv,
	names: Map<string, string>
): ParsedScreen | undefined => {
	const screenPath = joinPath("screens", index);
	if (!isRecord(rawScreen)) {
		ctx.add(screenPath, typeMessage("a map", rawScreen));
		return undefined;
	}
	ctx.read.checkAllowedKeys(rawScreen, screenPath, SCREEN_KEYS);
	const name = readScreenName(ctx, rawScreen.name, screenPath, names);
	const open = readScreenOpen(ctx, rawScreen.open, screenPath);
	const devices = readScreenDevices(ctx, rawScreen.devices, screenPath, env.deviceNames);
	const themes =
		rawScreen.themes === undefined
			? [...env.configuredThemes]
			: (readScreenThemes(ctx, rawScreen.themes, joinPath(screenPath, "themes"), env.configuredThemes) ?? [
					...env.configuredThemes,
				]);
	const waitMs =
		rawScreen.waitMs === undefined
			? 2000
			: (ctx.read.readWhole(rawScreen.waitMs, joinPath(screenPath, "waitMs"), { max: 60_000, min: 0 }) ?? 2000);
	const sameAsPath = joinPath(screenPath, "sameAs");
	const sameAs = rawScreen.sameAs === undefined ? [] : (ctx.read.readStringList(rawScreen.sameAs, sameAsPath) ?? []);
	const sameInThemes =
		rawScreen.sameInThemes === undefined
			? false
			: (ctx.read.readBoolean(rawScreen.sameInThemes, joinPath(screenPath, "sameInThemes")) ?? false);
	const scope: StepScope = { ...ctx, harness: env.harness, kinds: kindsOf(devices, env.devices) };
	const steps =
		rawScreen.steps === undefined ? [] : (validateSteps(scope, rawScreen.steps, joinPath(screenPath, "steps"), false) ?? []);
	if (name === undefined || open === undefined) {
		return undefined;
	}
	return {
		config: { devices, name, open, sameAs, sameInThemes, steps, themes, waitMs },
		sameAsNames: sameAs,
		sameAsPath,
	};
};

/** SPEC 3.7: `screens`, with every `sameAs` name checked against the screens of the file. */
export const validateScreens = (ctx: Context, raw: unknown, env: ScreenEnv): ScreenConfig[] => {
	if (raw === undefined) {
		return [];
	}
	if (!Array.isArray(raw)) {
		ctx.add("screens", typeMessage("a list", raw));
		return [];
	}
	const names = new Map<string, string>();
	const parsed: ParsedScreen[] = [];
	raw.forEach((rawScreen, index) => {
		const screen = validateScreen(ctx, rawScreen, index, env, names);
		if (screen !== undefined) {
			parsed.push(screen);
		}
	});
	for (const screen of parsed) {
		screen.sameAsNames.forEach((sameName, index) => {
			if (!names.has(sameName.toLowerCase())) {
				ctx.add(joinPath(screen.sameAsPath, index), `"${sameName}" is not in screens; use ${[...names.values()].join(", ")}`);
			}
		});
	}
	return parsed.map((screen) => screen.config);
};
