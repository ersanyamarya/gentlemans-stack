/**
 * The schema of apps/<app>/brand-assets.config.json and its loader. Everything app-specific (copy, screens, card order,
 * store slots, capture defines, website output) is validated here, once, so a generator never meets a half-valid
 * config. Colours and the font are design-token names, resolved in tokens.ts.
 */
import fs from "node:fs";
import path from "node:path";
import type { CaptureConfig } from "@gentlemans-stack/capture";
import { loadConfig as loadCaptureConfig } from "@gentlemans-stack/capture";
import { z } from "zod";

const TONES = ["dark", "light"] as const;
export type Tone = (typeof TONES)[number];

export const DEVICES = ["iphone", "ipad", "duo", "duo-closed", "macos"] as const;
export type Device = (typeof DEVICES)[number];

export const STORE_SLOTS = ["ios", "ios-6.3", "ios-fold", "android", "ipad", "android-tablet", "macos"] as const;
export type StoreSlot = (typeof STORE_SLOTS)[number];

/** The capture device whose screenshots a store target shows. Android shows the iPhone and iPad captures; `ios-6.3` is
 * the App Store's 6.1"/6.3" iPhone slot, the same iPhone captures on a 1206x2622 canvas.
 * `ios-fold` is the App Store's iPhone Duo (foldable) slot: the unfolded Duo (`duo`, landscape) with, on cards that ask
 * for it, the closed phone (`duo-closed`, the outer display) on a 2853x2007 canvas. */
export const SLOT_DEVICE: Readonly<Record<StoreSlot, Device>> = {
	android: "iphone",
	"android-tablet": "ipad",
	ios: "iphone",
	"ios-6.3": "iphone",
	"ios-fold": "duo",
	ipad: "ipad",
	macos: "macos",
};

const fraction = z.number().min(0).max(1);

const calloutSchema = z.strictObject({
	left: fraction,
	rect: z.tuple([fraction, fraction, fraction, fraction]),
	top: fraction,
	width: fraction,
});

const cardSchema = z.strictObject({
	body: z.string().min(1),
	bodyDesktop: z.string().optional(),
	bodyTablet: z.string().optional(),
	callout: calloutSchema.optional(),
	screen: z.string().min(1),
	/** `ios-fold` only: also show the closed (outer display) phone beside the open one. */
	closed: z.boolean().optional(),
	cover: z.boolean().optional(),
	name: z.string().regex(/^[a-z0-9-]+$/u, "use lowercase letters, digits and dashes: it becomes part of the file name"),
	pair: z.boolean().optional(),
	skip: z.array(z.enum(STORE_SLOTS)).optional(),
	title: z.string().min(1),
	position: z.enum(["center", "left", "right"]),
});

const screenSchema = z.strictObject({
	action: z.string().min(1).optional(),
	name: z.string().regex(/^[a-z0-9_-]+$/iu, "use letters, digits, dashes and underscores: it becomes a file name"),
	route: z.string().startsWith("/"),
	waitMs: z.number().int().positive().optional(),
});

const colorsSchema = z.strictObject({
	/** The accent colour token. Defaults to the brand's accent (docs/brand/brand.identity.json). */
	accent: z.string().min(1).optional(),
	background: z.string().default("background"),
	body: z.string().default("textSecondary"),
	surface: z.string().default("surface"),
	text: z.string().default("text"),
});

export const configSchema = z
	.strictObject({
		/** The JSON Schema this file follows; only the editor reads it. */
		$schema: z.string().optional(),
		app: z
			.strictObject({
				/** The name drawn on cards and the website. Defaults to the brand's name. */
				brandName: z.string().min(1).optional(),
				/** The app icon PNGs `pnpm brand` makes (the Flutter target's output folder); read, never made here. */
				icon: z
					.strictObject({
						dark: z.string().min(1).default("assets/icon/dark.png"),
						light: z.string().min(1).default("assets/icon/light.png"),
					})
					.prefault({}),
			})
			.prefault({}),
		/** The App Store product page header (21:9 and 16:9): one screen per device kind, side by side. */
		appleHeader: z
			.strictObject({
				screens: z.partialRecord(z.enum(DEVICES), z.string().min(1)),
				title: z.string().min(1),
			})
			.optional(),
		/** Every key defaults to the brand's own (docs/brand/brand.identity.json), so most apps leave this out. */
		brand: z
			.strictObject({
				colors: colorsSchema.prefault({}),
				font: z.string().min(1).optional(),
				/** Another tokens.json for this app only. Defaults to the project's (`tokens.file` in docs/brand/brand.identity.json). */
				tokens: z.string().min(1).optional(),
			})
			.prefault({}),
		/** The 1.3.0 capture block. Optional: an app with a capture.yaml in its folder captures from that file (SPEC 7.4); an app may not have both. */
		capture: z
			.strictObject({
				dartDefines: z.record(z.string(), z.string()).default({}),
				devices: z.array(z.enum(DEVICES)).min(1).default(["iphone"]),
				screens: z.array(screenSchema).min(1),
			})
			.optional(),
		/** The Play Store feature graphic and the share card of the website, both drawn with iPhone screens. Leave it out for an app without one. */
		featureGraphic: z.strictObject({ screens: z.array(z.string().min(1)).min(1).max(2), title: z.string().min(1) }).optional(),
		store: z.strictObject({
			cards: z.array(cardSchema).min(1),
			slots: z.array(z.enum(STORE_SLOTS)).min(1).default(["ios", "android"]),
		}),
		website: z.strictObject({
			publicDir: z.string().min(1),
			shareCard: z.strictObject({ title: z.string().min(1) }).optional(),
			shots: z
				.array(
					z.strictObject({
						screen: z.string().min(1),
						device: z.enum(DEVICES).default("iphone"),
						width: z.number().int().positive(),
					})
				)
				.default([]),
		}),
		/** The YouTube channel banner (2048x1152): one or two screens, the title beside them. Optional: the profile picture and watermark need no config. */
		youtube: z
			.strictObject({
				banner: z.strictObject({ screens: z.array(z.string().min(1)).min(1).max(2), title: z.string().min(1) }).optional(),
			})
			.optional(),
	})
	.superRefine((config, ctx) => {
		if (config.capture === undefined) {
			return;
		}
		const { devices, screens } = config.capture;
		for (const issue of captureUseIssues(config, { devices, screens: screens.map((screen) => screen.name) })) {
			ctx.addIssue({ code: "custom", message: issue.message, path: issue.path });
		}
	});

export type Config = z.infer<typeof configSchema>;
export type Card = Config["store"]["cards"][number];
export type Position = Card["position"];

/** The captured screens and devices that the rest of the config refers to. */
export type CaptureView = { devices: readonly Device[]; screens: readonly string[] };

type Issue = { message: string; path: (string | number)[] };

/** The screens the feature graphic and the YouTube banner name, with where each is named. */
const phoneScreens = (config: Pick<Config, "featureGraphic" | "youtube">): { path: (string | number)[]; screen: string }[] => [
	...(config.featureGraphic?.screens ?? []).map((screen, i) => ({ path: ["featureGraphic", "screens", i], screen })),
	...(config.youtube?.banner?.screens ?? []).map((screen, i) => ({ path: ["youtube", "banner", "screens", i], screen })),
];

/** The feature graphic, the website's share card and the YouTube banner are drawn with iPhone screens. */
const drawsPhones = (config: Pick<Config, "featureGraphic" | "youtube">): boolean =>
	config.featureGraphic !== undefined || config.youtube?.banner !== undefined;

/**
 * The checks that tie the cards, the website, the YouTube banner and the Apple header to the captured screens and
 * devices. They run on the capture block, or on the view of capture.yaml, so both sources are checked the same way.
 */
export const captureUseIssues = (
	config: Pick<Config, "appleHeader" | "featureGraphic" | "store" | "website" | "youtube">,
	capture: CaptureView
): Issue[] => {
	const issues: Issue[] = [];
	const issue = (pathParts: (string | number)[], message: string): void => {
		issues.push({ message, path: pathParts });
	};
	const screens = new Set(capture.screens);
	if (screens.size !== capture.screens.length) {
		issue(["capture", "screens"], "screen names must be unique");
	}
	const known = (pathParts: (string | number)[], name: string): void => {
		if (!screens.has(name)) {
			issue(pathParts, `"${name}" is not a screen in capture.screens`);
		}
	};
	const devices: readonly string[] = capture.devices;
	for (const { path: where, screen } of phoneScreens(config)) {
		known(where, screen);
	}
	for (const [device, name] of Object.entries(config.appleHeader?.screens ?? {})) {
		known(["appleHeader", "screens", device], name);
		if (!devices.includes(device)) {
			issue(["appleHeader", "screens", device], `"${device}" is not in capture.devices`);
		}
	}
	if (config.appleHeader && Object.keys(config.appleHeader.screens).length === 0) {
		issue(["appleHeader", "screens"], "name a screen for at least one device");
	}
	for (const [i, shot] of config.website.shots.entries()) {
		known(["website", "shots", i, "screen"], shot.screen);
		if (!devices.includes(shot.device)) {
			issue(["website", "shots", i, "device"], `"${shot.device}" is not in capture.devices`);
		}
	}
	const names = new Set<string>();
	for (const [i, card] of config.store.cards.entries()) {
		known(["store", "cards", i, "screen"], card.screen);
		if (names.has(card.name)) {
			issue(["store", "cards", i, "name"], `duplicate card name "${card.name}"`);
		}
		names.add(card.name);
	}
	for (const [i, target] of config.store.slots.entries()) {
		if (!devices.includes(SLOT_DEVICE[target])) {
			issue(["store", "slots", i], `"${target}" needs "${SLOT_DEVICE[target]}" in capture.devices`);
		}
	}
	if (drawsPhones(config) && !devices.includes("iphone")) {
		issue(["capture", "devices"], 'the feature graphic, share card and YouTube banner show phones, so "iphone" is required');
	}
	return issues;
};

const CONFIG_FILE = "brand-assets.config.json";
export const CAPTURE_FILE = "capture.yaml";

const isDevice = (name: string): name is Device => (DEVICES as readonly string[]).includes(name);

/**
 * SPEC 7.4: the conditions under which the store, website and YouTube code can read the pictures of capture.yaml.
 * Returns the view of the captured screens and devices, or throws the reason it does not fit.
 */
const fitToBrand = (capture: CaptureConfig): CaptureView & { block: NonNullable<Config["capture"]> } => {
	const misfit = (reason: string): never => {
		throw new Error(`${CAPTURE_FILE} does not fit brand-assets: ${reason}`);
	};
	for (const screen of Object.values(capture.screens)) {
		if (!(screen.themes.includes("light") && screen.themes.includes("dark"))) {
			misfit(`screen "${screen.name}" must be in both themes, because brand-assets reads light and dark`);
		}
	}
	const devices = Object.keys(capture.devices).filter(isDevice);
	const screens = Object.values(capture.screens).map((screen) => ({
		name: screen.name,
		route: screen.open,
		waitMs: screen.waitMs,
	}));
	return {
		block: { dartDefines: {}, devices, screens },
		devices,
		screens: screens.map((screen) => screen.name),
	};
};

/**
 * The app's name and the folder its pictures are in and go to: `app` and `output` of capture.yaml, else the folder's
 * name and `dist/<name>`.
 */
export const appTarget = (appRoot: string, root: string): { dist: string; name: string } => {
	const file = path.join(appRoot, CAPTURE_FILE);
	if (fs.existsSync(file)) {
		const capture = loadCaptureConfig(file, root, path.relative(root, file));
		return { dist: path.resolve(root, capture.output), name: capture.app };
	}
	const name = path.basename(appRoot);
	return { dist: path.join(root, "dist", name), name };
};

/**
 * Reads and validates `<appRoot>/brand-assets.config.json`, failing with every problem listed at once. The captures
 * come from the folder's capture.yaml when that file exists, else from the capture block; an app may not have both.
 */
export const loadConfig = (appRoot: string, root = path.resolve(appRoot, "..", "..")): Config => {
	const file = path.join(appRoot, CONFIG_FILE);
	if (!fs.existsSync(file)) {
		throw new Error(`Missing ${file}. Write one (schema: tools/brand-assets/README.md, "Config").`);
	}
	const result = configSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
	if (!result.success) {
		const lines = result.error.issues.map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`);
		throw new Error(`Invalid ${file}:\n${lines.join("\n")}`);
	}
	const captureFile = path.join(appRoot, CAPTURE_FILE);
	if (!fs.existsSync(captureFile)) {
		if (result.data.capture === undefined) {
			throw new Error(`Missing ${CAPTURE_FILE} in ${appRoot}: write one, or add a capture block to ${CONFIG_FILE}.`);
		}
		return result.data;
	}
	if (result.data.capture !== undefined) {
		throw new Error(`Both ${CAPTURE_FILE} and the capture block in ${CONFIG_FILE} exist; delete the capture block.`);
	}
	const capture = loadCaptureConfig(captureFile, root, path.relative(root, captureFile));
	const view = fitToBrand(capture);
	const config = { ...result.data, capture: view.block };
	const issues = captureUseIssues(config, view);
	if (issues.length > 0) {
		const lines = issues.map((item) => `  - ${item.path.join(".")}: ${item.message}`);
		throw new Error(`Invalid ${file} for the captures of ${CAPTURE_FILE}:\n${lines.join("\n")}`);
	}
	return config;
};
