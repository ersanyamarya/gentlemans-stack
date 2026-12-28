import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { DeviceConfig, DeviceKind, Driver, ScreenConfig, Theme } from "./config/index.ts";
import { THEMES } from "./config/index.ts";

export type ScreenshotRecord = {
	device: string;
	file: string;
	height: number;
	kind: DeviceKind;
	screen: string;
	sha256: string;
	takenAt: string;
	theme: Theme;
	width: number;
};

export type VideoRecord = {
	audioCodec: null | string;
	bytes: number;
	device: string;
	durationSeconds: number;
	file: string;
	fps: number;
	height: number;
	journey: string;
	kind: DeviceKind;
	madeAt: string;
	poster: null | string;
	profile: string;
	sha256: string;
	theme: Theme;
	videoCodec: string;
	width: number;
};

export type CaptureIndex = {
	app: string;
	driver: Driver;
	finishedAt: string;
	protocol: number;
	schema: 1;
	screenshots: ScreenshotRecord[];
	startedAt: string;
	tool: string;
	videos: VideoRecord[];
};

export type ScreenRule = { sameAs: readonly string[]; sameInThemes: boolean };

export type CheckShot = {
	device: string;
	deviceConfig: DeviceConfig;
	/** Relative to the captures folder: `<device>/<screen>.png` or `<device>/dark/<screen>.png`. */
	file: string;
	name: string;
	sameAs: readonly string[];
	sameInThemes: boolean;
	shotBy?: "harness" | "host";
	takenAt?: string;
	theme: Theme;
};

export type CheckCapturesOptions = {
	app: string;
	capturesDir: string;
	driver: Driver;
	/** Files that already existed before this run (kept from the last output). Relative to `capturesDir`. */
	existingFiles?: Iterable<string>;
	finishedAt: string;
	/** True when the run selected only some devices, themes or screens. */
	filtered: boolean;
	previous?: { capturesDir: string; index: CaptureIndex };
	protocol: number;
	/** Rules for every configured screen, including kept screens not captured this run. */
	screenRules?: ReadonlyMap<string, ScreenRule>;
	shots: readonly CheckShot[];
	startedAt: string;
	tool: string;
	videos?: VideoRecord[];
};

export type CheckCapturesResult = {
	failures: string[];
	index: CaptureIndex;
};

type Image = { data: Buffer; height: number; width: number };

/** Pixels of the same value are compared through one number: red, green, blue and alpha, 8 bits each. */
const RED = 16_777_216;
const GREEN = 65_536;
const BLUE = 256;
/** SPEC 7.3: the title bar of a host-grabbed Mac window is left out of the blank and same-picture checks. */
const TITLE_BAR_POINTS = 28;
const BLANK_SHARE = 0.999;
const SAME_SHARE = 0.001;

const shotLabel = (shot: Pick<CheckShot, "device" | "name" | "theme">): string => `${shot.device}/${shot.theme}/${shot.name}`;

const shotKey = (shot: Pick<CheckShot, "device" | "name" | "theme">): string =>
	`${shot.device}\u0000${shot.theme}\u0000${shot.name}`;

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

const sortShots = <T extends { device: string; name: string; theme: string }>(shots: readonly T[]): T[] =>
	[...shots].sort((a, b) => a.device.localeCompare(b.device) || a.theme.localeCompare(b.theme) || a.name.localeCompare(b.name));

const groupBy = <T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> => {
	const groups = new Map<K, T[]>();
	for (const item of items) {
		const key = keyOf(item);
		const list = groups.get(key) ?? [];
		list.push(item);
		groups.set(key, list);
	}
	return groups;
};

const readPng = async (file: string): Promise<Image | null> => {
	try {
		const metadata = await sharp(file).metadata();
		if (metadata.format !== "png") {
			return null;
		}
		const { data, info } = await sharp(file).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		if (info.channels !== 4) {
			return null;
		}
		return { data, height: info.height, width: info.width };
	} catch {
		return null;
	}
};

/** The rows left out of the checks: the title bar of a Mac window that the host grabbed. */
const skipRowsOf = (shot: Pick<CheckShot, "deviceConfig" | "shotBy">): number => {
	if (shot.deviceConfig.kind === "mac-window" && shot.shotBy === "host") {
		return TITLE_BAR_POINTS * (shot.deviceConfig.scale ?? 2);
	}
	return 0;
};

/** The colour of one pixel as a single number; every fully transparent pixel is 0. */
const pixelKey = (data: Buffer, offset: number): number => {
	const alpha = data[offset + 3] ?? 0;
	if (alpha === 0) {
		return 0;
	}
	return (data[offset] ?? 0) * RED + (data[offset + 1] ?? 0) * GREEN + (data[offset + 2] ?? 0) * BLUE + alpha;
};

const decodePixel = (key: number): [number, number, number, number] => [
	Math.floor(key / RED),
	Math.floor(key / GREEN) % 256,
	Math.floor(key / BLUE) % 256,
	key % 256,
];

/** The most common colour and how many pixels have it, counted below the skipped rows. */
const dominantColour = (image: Image, start: number): { count: number; key: number } => {
	const counts = new Map<number, number>();
	for (let offset = start; offset < image.data.length; offset += 4) {
		const key = pixelKey(image.data, offset);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	let dominant = { count: 0, key: 0 };
	for (const [key, count] of counts) {
		if (count > dominant.count) {
			dominant = { count, key };
		}
	}
	return dominant;
};

/** SPEC 7.3: at least 99.9 % of pixels are within 2 of the most common colour in every channel. */
const isBlank = (image: Image, skipTopRows: number): boolean => {
	const skip = Math.max(0, Math.min(skipTopRows, image.height));
	const total = image.width * (image.height - skip);
	if (total <= 0) {
		return true;
	}
	const start = skip * image.width * 4;
	const dominant = dominantColour(image, start);
	if (dominant.count / total >= BLANK_SHARE) {
		return true;
	}
	if (dominant.key === 0) {
		return false;
	}
	const [dr, dg, db, da] = decodePixel(dominant.key);
	let within = 0;
	for (let offset = start; offset < image.data.length; offset += 4) {
		const alpha = image.data[offset + 3] ?? 0;
		if (alpha === 0) {
			continue;
		}
		if (
			Math.abs((image.data[offset] ?? 0) - dr) <= 2 &&
			Math.abs((image.data[offset + 1] ?? 0) - dg) <= 2 &&
			Math.abs((image.data[offset + 2] ?? 0) - db) <= 2 &&
			Math.abs(alpha - da) <= 2
		) {
			within += 1;
		}
	}
	return within / total >= BLANK_SHARE;
};

/** SPEC 7.3: two pictures of the same size, where at most 0.1 % of pixels differ by more than 8 in any channel. */
const samePicture = (a: Image, b: Image, skipTopRows: number): boolean => {
	if (a.width !== b.width || a.height !== b.height) {
		return false;
	}
	const skip = Math.max(0, Math.min(skipTopRows, a.height));
	const total = a.width * (a.height - skip);
	if (total <= 0) {
		return true;
	}
	let different = 0;
	for (let offset = skip * a.width * 4; offset < a.data.length; offset += 4) {
		const alphaA = a.data[offset + 3] ?? 0;
		const alphaB = b.data[offset + 3] ?? 0;
		if (alphaA === 0 && alphaB === 0) {
			continue;
		}
		const far =
			Math.abs((a.data[offset] ?? 0) - (b.data[offset] ?? 0)) > 8 ||
			Math.abs((a.data[offset + 1] ?? 0) - (b.data[offset + 1] ?? 0)) > 8 ||
			Math.abs((a.data[offset + 2] ?? 0) - (b.data[offset + 2] ?? 0)) > 8 ||
			Math.abs(alphaA - alphaB) > 8;
		if (far) {
			different += 1;
		}
	}
	return different / total <= SAME_SHARE;
};

const expectedSize = (config: DeviceConfig): { height: number; width: number } | undefined => {
	if (config.kind === "terminal" || config.size === undefined) {
		return undefined;
	}
	const scale = config.scale ?? 2;
	return { height: config.size[1] * scale, width: config.size[0] * scale };
};

/** Files below `dir`, relative to it, with `/` separators. */
const relativeFiles = (dir: string, prefix = ""): string[] => {
	if (!fs.existsSync(dir)) {
		return [];
	}
	const files: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
		if (entry.isDirectory()) {
			files.push(...relativeFiles(path.join(dir, entry.name), relative));
		} else if (entry.isFile()) {
			files.push(relative);
		}
	}
	return files;
};

/** Whether two screens may share a picture: neither lists the other in `sameAs`. */
const mayShare = (a: string, aSameAs: readonly string[], b: string, bSameAs: readonly string[]): boolean =>
	!(aSameAs.some((name) => sameName(name, b)) || bSameAs.some((name) => sameName(name, a)));

type Loaded = Map<string, Image>;
type RuleFor = (shot: CheckShot) => ScreenRule;

/** Step 1: every shot has a readable PNG. The images are read in parallel. */
const loadExpected = async (shots: readonly CheckShot[], capturesDir: string): Promise<{ failures: string[]; loaded: Loaded }> => {
	const ordered = sortShots(shots);
	const results = await Promise.all(
		ordered.map(async (shot): Promise<{ failure: string } | { image: Image; key: string }> => {
			const file = path.join(capturesDir, shot.file);
			if (!fs.existsSync(file)) {
				return { failure: `${shotLabel(shot)}: no screenshot was written` };
			}
			const image = await readPng(file);
			return image === null ? { failure: `${shotLabel(shot)}: not a readable PNG` } : { image, key: shotKey(shot) };
		})
	);
	const failures: string[] = [];
	const loaded: Loaded = new Map();
	for (const result of results) {
		if ("failure" in result) {
			failures.push(result.failure);
		} else {
			loaded.set(result.key, result.image);
		}
	}
	return { failures, loaded };
};

/** Step 2: no file in the captures folder that this run neither planned nor kept. */
const unexpectedFiles = (
	capturesDir: string,
	shots: readonly CheckShot[],
	existingFiles: Iterable<string> | undefined
): string[] => {
	const expected = new Set(shots.map((shot) => shot.file));
	const existing = new Set(existingFiles ?? []);
	const failures: string[] = [];
	for (const relative of relativeFiles(capturesDir)) {
		if (relative === "index.json" || expected.has(relative) || existing.has(relative)) {
			continue;
		}
		const slash = relative.indexOf("/");
		const device = slash < 0 ? "." : relative.slice(0, slash);
		const file = slash < 0 ? relative : relative.slice(slash + 1);
		failures.push(`${device}: unexpected file ${file}`);
	}
	return failures;
};

/** Step 3, the size of a picture: the device's size times its scale, and every screen of a device the same size. */
const sizeFailures = (
	shot: CheckShot,
	image: Image,
	expected: { height: number; width: number } | undefined,
	firstSize: Image | undefined
): string[] => {
	const failures: string[] = [];
	const label = shotLabel(shot);
	if (expected !== undefined && (image.width !== expected.width || image.height !== expected.height)) {
		failures.push(`${label}: is ${image.width}x${image.height}, expected ${expected.width}x${expected.height}`);
	}
	if (firstSize !== undefined && (image.width !== firstSize.width || image.height !== firstSize.height)) {
		failures.push(`${label}: is ${image.width}x${image.height}, but the other screens are ${firstSize.width}x${firstSize.height}`);
	}
	return failures;
};

/** Step 3, the Duo: `open` is wider than high, `closed` is higher than wide. */
const postureFailures = (shot: CheckShot, image: Image): string[] => {
	const config = shot.deviceConfig;
	const isDuo = config.kind === "ios-simulator" && (config.simulator === "duo" || (config.simulator?.includes("Duo") ?? false));
	if (!isDuo) {
		return [];
	}
	const expected = config.posture ?? (sameName(shot.device, "duo-closed") ? "closed" : "open");
	const actual = image.width > image.height ? "open" : "closed";
	return actual === expected ? [] : [`${shotLabel(shot)}: the Duo is ${actual}, expected ${expected}`];
};

/** Step 3, per device: size, same size, Duo posture and blank. */
const deviceShotFailures = (deviceShots: readonly CheckShot[], loaded: Loaded): string[] => {
	const config = deviceShots[0]?.deviceConfig;
	if (config === undefined) {
		return [];
	}
	const expected = expectedSize(config);
	const checkSameSize = !(config.kind === "mac-window" && config.size === undefined);
	let firstSize: Image | undefined;
	const failures: string[] = [];
	for (const shot of deviceShots) {
		const image = loaded.get(shotKey(shot));
		if (image === undefined) {
			continue;
		}
		failures.push(...sizeFailures(shot, image, expected, checkSameSize ? firstSize : undefined));
		firstSize ??= image;
		failures.push(...postureFailures(shot, image));
		if (isBlank(image, skipRowsOf(shot))) {
			failures.push(`${shotLabel(shot)}: the picture is blank`);
		}
	}
	return failures;
};

/** Step 4: two screens of one device and theme may not share a picture, unless `sameAs` allows it. */
const samePictureFailures = (shots: readonly CheckShot[], loaded: Loaded, ruleFor: RuleFor): string[] => {
	const failures: string[] = [];
	for (const list of groupBy(sortShots(shots), (shot) => `${shot.device}\u0000${shot.theme}`).values()) {
		for (const [index, first] of list.entries()) {
			for (const second of list.slice(index + 1)) {
				if (!mayShare(first.name, ruleFor(first).sameAs, second.name, ruleFor(second).sameAs)) {
					continue;
				}
				const imageA = loaded.get(shotKey(first));
				const imageB = loaded.get(shotKey(second));
				if (
					imageA !== undefined &&
					imageB !== undefined &&
					samePicture(imageA, imageB, Math.max(skipRowsOf(first), skipRowsOf(second)))
				) {
					failures.push(`${shotLabel(second)}: the same picture as ${first.name}; if that is right, add sameAs: [${first.name}]`);
				}
			}
		}
	}
	return failures;
};

/** Step 5: the light and dark picture of one screen may not be the same, unless `sameInThemes` says so. */
const sameThemeFailures = (shots: readonly CheckShot[], loaded: Loaded, ruleFor: RuleFor): string[] => {
	const failures: string[] = [];
	for (const pair of groupBy(sortShots(shots), (shot) => `${shot.device}\u0000${shot.name}`).values()) {
		const light = pair.find((shot) => shot.theme === "light");
		const dark = pair.find((shot) => shot.theme === "dark");
		if (light === undefined || dark === undefined || ruleFor(light).sameInThemes || ruleFor(dark).sameInThemes) {
			continue;
		}
		const imageLight = loaded.get(shotKey(light));
		const imageDark = loaded.get(shotKey(dark));
		if (
			imageLight !== undefined &&
			imageDark !== undefined &&
			samePicture(imageLight, imageDark, Math.max(skipRowsOf(light), skipRowsOf(dark)))
		) {
			failures.push(`${light.device}/${light.name}: light and dark are the same picture; if that is right, add sameInThemes: true`);
		}
	}
	return failures;
};

type KeptPicture = { image: Image; record: ScreenshotRecord };

/** Step 6 needs the pictures a filtered run kept from the last output, minus the ones it replaces. */
const readKeptPictures = async (
	filtered: boolean,
	previous: CheckCapturesOptions["previous"],
	newKeys: ReadonlySet<string>
): Promise<KeptPicture[]> => {
	if (!filtered || previous === undefined) {
		return [];
	}
	const candidates = previous.index.screenshots.filter(
		(record) => !newKeys.has(`${record.device}\u0000${record.theme}\u0000${record.screen}`)
	);
	const images = await Promise.all(candidates.map((record) => readPng(path.join(previous.capturesDir, record.file))));
	return candidates.flatMap((record, index) => {
		const image = images[index];
		return image === null || image === undefined ? [] : [{ image, record }];
	});
};

/** Step 6: a filtered run compares its new pictures with the kept ones, the same way as steps 4 and 5. */
const keptFailures = (
	shots: readonly CheckShot[],
	loaded: Loaded,
	kept: readonly KeptPicture[],
	rules: ReadonlyMap<string, ScreenRule>
): string[] => {
	const ordered = sortShots(shots);
	return kept.flatMap(({ image, record }) => {
		const keptRule = rules.get(record.screen.toLowerCase()) ?? { sameAs: [], sameInThemes: false };
		return ordered.flatMap((shot) => {
			const newImage = loaded.get(shotKey(shot));
			return newImage === undefined ? [] : keptShotFailures(shot, newImage, { image, keptRule, record }, rules);
		});
	});
};

/** One new picture against one kept picture of the same device; the same screen in the other theme, or another screen in this theme. */
const keptShotFailures = (
	shot: CheckShot,
	newImage: Image,
	kept: { image: Image; keptRule: ScreenRule; record: ScreenshotRecord },
	rules: ReadonlyMap<string, ScreenRule>
): string[] => {
	const { image, keptRule, record } = kept;
	if (shot.device !== record.device) {
		return [];
	}
	const skip = skipRowsOf(shot);
	if (shot.theme === record.theme && !sameName(shot.name, record.screen)) {
		const shares = mayShare(shot.name, ruleOf(shot, rules).sameAs, record.screen, keptRule.sameAs);
		return shares && samePicture(newImage, image, skip)
			? [`${shotLabel(shot)}: the same picture as ${record.screen}; if that is right, add sameAs: [${record.screen}]`]
			: [];
	}
	if (sameName(shot.name, record.screen) && shot.theme !== record.theme) {
		const sameInThemes = ruleOf(shot, rules).sameInThemes || keptRule.sameInThemes;
		return !sameInThemes && samePicture(newImage, image, skip)
			? [`${shot.device}/${shot.name}: light and dark are the same picture; if that is right, add sameInThemes: true`]
			: [];
	}
	return [];
};

/** The rule of a shot: from the yaml when the screen is configured, else from the shot itself. */
const ruleOf = (shot: CheckShot, rules: ReadonlyMap<string, ScreenRule>): ScreenRule =>
	rules.get(shot.name.toLowerCase()) ?? { sameAs: shot.sameAs, sameInThemes: shot.sameInThemes };

/** Step 7: `index.json` lists the new pictures, plus the kept ones a filtered run did not replace. */
const buildIndex = (options: CheckCapturesOptions, loaded: Loaded, keptRecords: readonly ScreenshotRecord[]): CaptureIndex => {
	const newRecords: ScreenshotRecord[] = [];
	for (const shot of sortShots(options.shots)) {
		const image = loaded.get(shotKey(shot));
		if (image === undefined) {
			continue;
		}
		const sha256 = crypto
			.createHash("sha256")
			.update(fs.readFileSync(path.join(options.capturesDir, shot.file)))
			.digest("hex");
		newRecords.push({
			device: shot.device,
			file: shot.file,
			height: image.height,
			kind: shot.deviceConfig.kind,
			screen: shot.name,
			sha256,
			takenAt: shot.takenAt ?? options.finishedAt,
			theme: shot.theme,
			width: image.width,
		});
	}
	const screenshots = [...newRecords, ...keptRecords].sort(
		(a, b) => a.device.localeCompare(b.device) || a.theme.localeCompare(b.theme) || a.screen.localeCompare(b.screen)
	);
	const videos = options.videos ?? (options.filtered ? (options.previous?.index.videos ?? []) : []);
	videos.sort((a, b) => a.journey.localeCompare(b.journey) || a.profile.localeCompare(b.profile));
	return {
		app: options.app,
		driver: options.driver,
		finishedAt: options.finishedAt,
		protocol: options.protocol,
		schema: 1,
		screenshots,
		startedAt: options.startedAt,
		tool: options.tool,
		videos,
	};
};

/**
 * The screenshot checks of SPEC 7.3 and `captures/index.json`. All checks run and every failure is returned.
 * `index.json` is written into `capturesDir` only when there are no failures, so the folder can be swapped in atomically.
 */
export const checkCaptures = async (options: CheckCapturesOptions): Promise<CheckCapturesResult> => {
	const { capturesDir, filtered, previous, shots } = options;
	const rules = options.screenRules ?? new Map<string, ScreenRule>();
	const ruleFor = (shot: CheckShot): ScreenRule => ruleOf(shot, rules);
	const expected = await loadExpected(shots, capturesDir);
	const newKeys = new Set(shots.map(shotKey));
	const kept = await readKeptPictures(filtered, previous, newKeys);
	const byDevice = [...groupBy(sortShots(shots), (shot) => shot.device).values()];
	const failures = [
		...expected.failures,
		...unexpectedFiles(capturesDir, shots, options.existingFiles),
		...byDevice.flatMap((deviceShots) => deviceShotFailures(deviceShots, expected.loaded)),
		...samePictureFailures(shots, expected.loaded, ruleFor),
		...sameThemeFailures(shots, expected.loaded, ruleFor),
		...keptFailures(shots, expected.loaded, kept, rules),
	];
	const keptRecords = filtered
		? (previous?.index.screenshots ?? []).filter(
				(record) => !newKeys.has(shotKey({ device: record.device, name: record.screen, theme: record.theme }))
			)
		: [];
	const index = buildIndex(options, expected.loaded, keptRecords);
	if (failures.length === 0) {
		fs.mkdirSync(capturesDir, { recursive: true });
		fs.writeFileSync(path.join(capturesDir, "index.json"), `${JSON.stringify(index, null, "\t")}\n`);
	}
	return { failures, index };
};

/** SPEC 7.3 for a recording: a blank frame, or sampled frames that are all one picture. */
export const isStillOrBlank = async (files: readonly string[]): Promise<"blank" | "still" | undefined> => {
	const images = await Promise.all(files.map((file) => readPng(file)));
	const [first, ...rest] = images;
	if (!first || images.some((image) => image === null || isBlank(image, 0))) {
		return "blank";
	}
	return rest.every((image) => image !== null && samePicture(first, image, 0)) ? "still" : undefined;
};

/** Read an existing `captures/index.json`; returns null when missing or not readable. */
export const readIndex = (capturesDir: string): CaptureIndex | null => {
	const file = path.join(capturesDir, "index.json");
	try {
		const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<CaptureIndex>;
		if (raw.schema !== 1 || !Array.isArray(raw.screenshots) || !Array.isArray(raw.videos)) {
			return null;
		}
		return raw as CaptureIndex;
	} catch {
		return null;
	}
};

/** A screen job as the harness driver and checks see it. */
export type ShotJobPlan = {
	file: string;
	device: string;
	deviceConfig: DeviceConfig;
	name: string;
	screen: ScreenConfig;
	theme: Theme;
};

type PlanFilters = { devices?: readonly string[]; only?: readonly string[]; themes?: readonly Theme[] };

/** A screen is planned when it passes each filter that was given. */
const screenPasses = (screen: ScreenConfig, filters: PlanFilters): boolean => {
	const { devices = [], only = [], themes = [] } = filters;
	return (
		(only.length === 0 || only.includes(screen.name)) &&
		(themes.length === 0 || themes.some((theme) => screen.themes.includes(theme))) &&
		(devices.length === 0 || devices.some((device) => screen.devices.includes(device)))
	);
};

/** The jobs of one screen in one theme, one per device, in the order of the screen's devices. */
const screenJobs = (
	screen: ScreenConfig,
	theme: Theme,
	devices: Record<string, DeviceConfig>,
	filters: PlanFilters
): ShotJobPlan[] =>
	screen.devices.flatMap((deviceName) => {
		const deviceConfig = devices[deviceName];
		const wanted = filters.devices ?? [];
		if (deviceConfig === undefined || (wanted.length > 0 && !wanted.includes(deviceName))) {
			return [];
		}
		return [
			{
				device: deviceName,
				deviceConfig,
				file: `${deviceName}/${theme === "dark" ? "dark/" : ""}${screen.name}.png`,
				name: screen.name,
				screen,
				theme,
			},
		];
	});

/** Every screen/device/theme combination the filters select, in plan order (light screens, then dark screens). */
export const planShotJobs = (
	screens: readonly ScreenConfig[],
	devices: Record<string, DeviceConfig>,
	configuredThemes: readonly Theme[],
	filters: PlanFilters
): ShotJobPlan[] => {
	const selected = screens.filter((screen) => screenPasses(screen, filters));
	const wantedThemes = filters.themes ?? [];
	return THEMES.filter(
		(theme) => configuredThemes.includes(theme) && (wantedThemes.length === 0 || wantedThemes.includes(theme))
	).flatMap((theme) =>
		selected.filter((screen) => screen.themes.includes(theme)).flatMap((screen) => screenJobs(screen, theme, devices, filters))
	);
};
