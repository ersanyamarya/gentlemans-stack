import { DEVICE_KEYS, DEVICE_KINDS, DRIVER_KINDS, NAME_PATTERN } from "../constants.ts";
import type { Context } from "../context.ts";
import { enumMessage, isRecord, joinPath, nameMessage, rangeMessage, typeMessage, usedTwiceMessage } from "../messages.ts";
import type { DeviceConfig, DeviceKind } from "../types.ts";

const SIZE_KINDS: readonly DeviceKind[] = ["mac-window", "offscreen", "browser", "terminal"];
const SCALE_KINDS: readonly DeviceKind[] = ["mac-window", "offscreen", "browser"];
const SIZE_REQUIRED_KINDS: readonly DeviceKind[] = ["offscreen", "browser", "terminal"];
const SCALES = [1, 2, 3] as const;

export const isDuoSimulator = (simulator: string): boolean => simulator === "duo" || simulator.includes("Duo");

const readKind = (ctx: Context, raw: Record<string, unknown>, devicePath: string): DeviceKind | undefined => {
	const kindPath = `${devicePath}.kind`;
	if (raw.kind === undefined) {
		ctx.add(kindPath, "is required");
		return undefined;
	}
	if (typeof raw.kind !== "string") {
		ctx.add(kindPath, typeMessage("a string", raw.kind));
		return undefined;
	}
	if (!(DEVICE_KINDS as readonly string[]).includes(raw.kind)) {
		ctx.add(kindPath, enumMessage(DEVICE_KINDS, raw.kind));
		return undefined;
	}
	const kind = raw.kind as DeviceKind;
	const { driver } = ctx;
	if (driver !== undefined && !DRIVER_KINDS[driver].includes(kind)) {
		ctx.add(kindPath, `driver "${driver}" cannot use kind "${kind}"; use ${DRIVER_KINDS[driver].join(", ")}`);
	}
	return kind;
};

/** `size` is a pair of logical pixels, or columns and rows for a terminal. */
const readSize = (ctx: Context, value: unknown, devicePath: string, kind: DeviceKind | undefined): [number, number] | undefined => {
	const sizePath = `${devicePath}.size`;
	if (value === undefined) {
		return undefined;
	}
	if (kind === undefined || !SIZE_KINDS.includes(kind)) {
		ctx.add(sizePath, "only for mac-window, offscreen, browser, terminal");
		return undefined;
	}
	if (!Array.isArray(value) || value.length !== 2 || value.some((item) => typeof item !== "number" || !Number.isInteger(item))) {
		ctx.add(sizePath, "must be a list of two whole numbers");
		return undefined;
	}
	let ok = true;
	value.forEach((item, index) => {
		if (item < 1 || item > 10_000) {
			ctx.add(joinPath(sizePath, index), rangeMessage(1, 10_000, item));
			ok = false;
		}
	});
	return ok ? [value[0] as number, value[1] as number] : undefined;
};

const defaultSize = (ctx: Context, kind: DeviceKind | undefined): [number, number] | undefined =>
	kind === "mac-window" && ctx.driver === "flutter" ? [1440, 900] : undefined;

const readScale = (ctx: Context, value: unknown, devicePath: string, kind: DeviceKind | undefined): number | undefined => {
	const scalePath = `${devicePath}.scale`;
	const applies = kind !== undefined && SCALE_KINDS.includes(kind);
	if (value === undefined) {
		return applies ? 2 : undefined;
	}
	if (!applies) {
		ctx.add(scalePath, "only for mac-window, offscreen, browser");
		return undefined;
	}
	if (!(SCALES as readonly unknown[]).includes(value)) {
		ctx.add(scalePath, enumMessage(SCALES, value));
		return undefined;
	}
	return value as number;
};

const readSimulator = (ctx: Context, value: unknown, devicePath: string, kind: DeviceKind | undefined): string | undefined => {
	if (value === undefined) {
		return undefined;
	}
	if (kind !== "ios-simulator") {
		ctx.add(`${devicePath}.simulator`, "only for ios-simulator");
		return undefined;
	}
	return ctx.read.readString(value, `${devicePath}.simulator`, { nonEmpty: true });
};

/** The simulator family a brand-assets name implies when `simulator` is not given. */
const simulatorByName = (name: string): string | undefined => {
	if (name === "iphone" || name === "ipad") {
		return name;
	}
	return name === "duo" || name === "duo-closed" ? "duo" : undefined;
};

const readPosture = (
	ctx: Context,
	value: unknown,
	device: DeviceConfig,
	devicePath: string,
	name: string
): DeviceConfig["posture"] => {
	const posturePath = `${devicePath}.posture`;
	if (value === undefined) {
		const duo = device.kind === "ios-simulator" && device.simulator !== undefined && isDuoSimulator(device.simulator);
		if (!duo) {
			return undefined;
		}
		return name === "duo-closed" ? "closed" : "open";
	}
	if (device.kind !== "ios-simulator") {
		ctx.add(posturePath, "only for ios-simulator");
		return undefined;
	}
	if (value !== "open" && value !== "closed") {
		ctx.add(posturePath, enumMessage(["open", "closed"], value));
		return undefined;
	}
	if (device.simulator !== undefined && !isDuoSimulator(device.simulator)) {
		ctx.add(posturePath, 'only for the "duo" simulator');
		return undefined;
	}
	return value;
};

const readEmulator = (ctx: Context, value: unknown, devicePath: string, kind: DeviceKind | undefined): string | undefined => {
	if (value === undefined) {
		return undefined;
	}
	if (kind !== "android-emulator") {
		ctx.add(`${devicePath}.emulator`, "only for android-emulator");
		return undefined;
	}
	return ctx.read.readString(value, `${devicePath}.emulator`, { nonEmpty: true });
};

const readFontSize = (ctx: Context, value: unknown, devicePath: string, kind: DeviceKind | undefined): number | undefined => {
	if (value === undefined) {
		return kind === "terminal" ? 16 : undefined;
	}
	if (kind !== "terminal") {
		ctx.add(`${devicePath}.fontSize`, "only for terminal");
		return undefined;
	}
	return ctx.read.readWhole(value, `${devicePath}.fontSize`, { max: 64, min: 8 });
};

/** The names that brand-assets reads have a fixed meaning (SPEC 3.6). */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one check per brand name, read in the order the names are listed
const checkBrandName = (ctx: Context, name: string, device: DeviceConfig, devicePath: string): void => {
	const { simulator } = device;
	const iosSimulator = device.kind === "ios-simulator" && simulator !== undefined;
	if (name === "iphone" || name === "ipad") {
		const family = name === "iphone" ? simulator?.includes("iPhone") && !simulator.includes("Duo") : simulator?.includes("iPad");
		const ok = iosSimulator && (simulator === name || family === true);
		if (!ok) {
			ctx.add(devicePath, `"${name}" must be an ${name === "ipad" ? "iPad" : "iPhone"} simulator, because brand-assets reads it`);
		}
	}
	if (name === "duo" || name === "duo-closed") {
		const expected = name === "duo-closed" ? "closed" : "open";
		const ok = iosSimulator && isDuoSimulator(simulator) && device.posture === expected;
		if (!ok) {
			ctx.add(devicePath, `"${name}" must be an iPhone Duo simulator, ${expected}, because brand-assets reads it`);
		}
	}
	if (name === "macos" && device.kind !== "mac-window") {
		ctx.add(devicePath, '"macos" must be a Mac window, because brand-assets reads it');
	}
};

/** One device: every key is checked against the kind, and the kind against the driver. */
const validateDevice = (ctx: Context, name: string, raw: Record<string, unknown>, devicePath: string): DeviceConfig => {
	ctx.read.checkAllowedKeys(raw, devicePath, DEVICE_KEYS);
	const kind = readKind(ctx, raw, devicePath);
	const device: DeviceConfig = { kind: kind ?? "offscreen" };
	const size = raw.size === undefined ? defaultSize(ctx, kind) : readSize(ctx, raw.size, devicePath, kind);
	if (size === undefined && raw.size === undefined && kind !== undefined && SIZE_REQUIRED_KINDS.includes(kind)) {
		ctx.add(`${devicePath}.size`, "is required");
	}
	if (size !== undefined) {
		device.size = size;
	}
	const scale = readScale(ctx, raw.scale, devicePath, kind);
	if (scale !== undefined) {
		device.scale = scale;
	}
	const simulator =
		readSimulator(ctx, raw.simulator, devicePath, kind) ?? (kind === "ios-simulator" ? simulatorByName(name) : undefined);
	if (kind === "ios-simulator" && simulator === undefined && raw.simulator === undefined) {
		ctx.add(`${devicePath}.simulator`, "is required: name a simulator, or use iphone, ipad or duo");
	}
	if (simulator !== undefined) {
		device.simulator = simulator;
	}
	const posture = readPosture(ctx, raw.posture, device, devicePath, name);
	if (posture !== undefined) {
		device.posture = posture;
	}
	const emulator = readEmulator(ctx, raw.emulator, devicePath, kind);
	if (emulator !== undefined) {
		device.emulator = emulator;
	}
	const fontSize = readFontSize(ctx, raw.fontSize, devicePath, kind);
	if (fontSize !== undefined) {
		device.fontSize = fontSize;
	}
	checkBrandName(ctx, name, device, devicePath);
	return device;
};

/** SPEC 3.6: `devices`, at least one, each name valid and used once without regard to case. */
export const validateDevices = (ctx: Context, raw: unknown): Record<string, DeviceConfig> => {
	const devices: Record<string, DeviceConfig> = {};
	if (raw === undefined) {
		ctx.add("devices", "is required");
		return devices;
	}
	if (!isRecord(raw)) {
		ctx.add("devices", typeMessage("a map", raw));
		return devices;
	}
	if (Object.keys(raw).length === 0) {
		ctx.add("devices", "must not be empty");
		return devices;
	}
	const seen = new Set<string>();
	for (const [name, rawDevice] of Object.entries(raw)) {
		const devicePath = `devices.${name}`;
		if (!NAME_PATTERN.test(name)) {
			ctx.add(devicePath, nameMessage(name));
		}
		const lower = name.toLowerCase();
		if (seen.has(lower)) {
			ctx.add(devicePath, usedTwiceMessage(name));
		}
		seen.add(lower);
		if (!isRecord(rawDevice)) {
			ctx.add(devicePath, typeMessage("a map", rawDevice));
			continue;
		}
		devices[name] = validateDevice(ctx, name, rawDevice, devicePath);
	}
	return devices;
};
