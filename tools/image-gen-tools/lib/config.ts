/**
 * Loads image-gen.config.json (copy, screens, output paths) and the brand colours from the design tokens. Every
 * generator reads through here, so nothing else hardcodes an app name, a colour or a path.
 */
import fs from "node:fs";
import path from "node:path";

export type Tone = "dark" | "light";
export type StoreTarget = "android" | "ios";
export type Variant = "center" | "left" | "right";

export type Card = {
	readonly body: string;
	readonly capture: string;
	readonly cover?: boolean;
	readonly name: string;
	/** Shows the screen in both themes, side by side, instead of one device. */
	readonly pair?: boolean;
	readonly skip?: readonly StoreTarget[];
	readonly title: string;
	readonly variant: Variant;
};

export type Screen = { readonly name: string; readonly path: string };

export type Config = {
	readonly app: {
		readonly brandName: string;
		readonly icon: { readonly dark: string; readonly light: string; readonly logo: string };
	};
	readonly brand: {
		readonly accentToken: string;
		readonly fontFamily: string;
		readonly fontsHref: string;
		readonly tokens: string;
	};
	readonly cards: readonly Card[];
	readonly captures: { readonly scheme: string; readonly screens: readonly Screen[] };
	readonly featureGraphic: { readonly title: string };
	readonly project: string;
	readonly website: { readonly publicDir: string; readonly shots: readonly { readonly capture: string; readonly width: number }[] };
};

/** Colours one ground needs. `accent` marks the key word of a headline. */
export type ToneColors = {
	readonly accent: string;
	readonly background: string;
	readonly body: string;
	readonly surface: string;
	readonly text: string;
};

export type Palette = Readonly<Record<Tone, ToneColors>>;

/** The tool's own folder: tools/image-gen-tools. */
export const TOOL_DIR = path.resolve(import.meta.dirname, "..");
export const REPO_ROOT = path.resolve(TOOL_DIR, "..", "..");
export const CAPTURES = path.join(TOOL_DIR, "captures");

export const config: Config = JSON.parse(fs.readFileSync(path.join(TOOL_DIR, "image-gen.config.json"), "utf8"));

export const APP_ROOT = path.join(REPO_ROOT, "apps", config.project);
export const DIST = path.join(REPO_ROOT, "dist", config.project);

/** Absolute path of an app-relative file, e.g. `assets/icon/light.png`. */
export const appFile = (relative: string): string => path.join(APP_ROOT, relative);

type TokenColors = Record<string, string>;

const tokens: { color: Record<Tone, TokenColors> } = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, config.brand.tokens), "utf8"));

const toneColors = (tone: Tone): ToneColors => {
	const colors = tokens.color[tone];
	const accent = colors[config.brand.accentToken];
	if (!accent) {
		throw new Error(`No color "${config.brand.accentToken}" in ${config.brand.tokens} (${tone}).`);
	}
	return {
		accent,
		background: colors.background ?? "#FFFFFF",
		body: colors.textSecondary ?? colors.text ?? "#737373",
		surface: colors.surface ?? colors.background ?? "#F5F5F5",
		text: colors.text ?? "#0A0A0A",
	};
};

/** Dark ground for dark copy and light ground for light copy; both come from the design tokens. */
export const palette: Palette = { dark: toneColors("dark"), light: toneColors("light") };
