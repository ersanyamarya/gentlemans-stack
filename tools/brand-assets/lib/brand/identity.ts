/**
 * The brand's identity, read once from docs/brand/brand.identity.json: its name, its mark, the font of the name and the two
 * colours, as token names. Everything the generators draw comes from here and from ui-libs/design-tokens.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { TokenFontEntry, Tokens } from "../kit/tokens.ts";
import { fontFacesOf, lockupFontFile, readTokensFile } from "../kit/tokens.ts";
import { usedRoles } from "./mark.ts";

export const BRAND_DIR = "docs/brand";

/** Where the design tokens live in a Gentleman's Stack project. A project elsewhere sets `tokens` in brand.identity.json. */
export const DEFAULT_TOKENS_FILE = "ui-libs/design-tokens/src/tokens.json";
export const DEFAULT_FONTS_DIR = "ui-libs/design-tokens/fonts";

export const identitySchema = z.strictObject({
	/** The JSON Schema this file follows; only the editor reads it. */
	$schema: z.string().optional(),
	accentName: z.boolean().default(true),
	colors: z.strictObject({
		accent: z.string().min(1),
		text: z.string().min(1),
		secondary: z.string().min(1).optional(),
		tertiary: z.string().min(1).optional(),
	}),
	font: z.string().min(1),
	mark: z.string().min(1),
	name: z.string().min(1),
	/** Where the design tokens are, relative to the project root. Both keys default to the stack's layout. */
	tokens: z
		.strictObject({
			file: z.string().min(1).default(DEFAULT_TOKENS_FILE),
			fonts: z.string().min(1).default(DEFAULT_FONTS_DIR),
		})
		.prefault({}),
});

/** The colours one theme of the brand mark uses. */
export type IdentityColors = {
	readonly accent: string;
	readonly background: string;
	readonly ink: string;
	readonly secondary?: string;
	readonly tertiary?: string;
};

export type Identity = {
	/** The accent colour's token name, such as `ring`. */
	readonly accentToken: string;
	/** Whether the last word of the name takes the accent colour (the default) or the whole name stays in the ink. */
	readonly accentName: boolean;
	readonly dark: IdentityColors;
	/** The font's token name, such as `sans`. */
	readonly fontToken: string;
	/** Absolute path of the bold font file the name is drawn with. */
	readonly fontFile: string;
	readonly light: IdentityColors;
	/** The mark's SVG source. */
	readonly mark: string;
	readonly name: string;
};

export type TokenFont = {
	/** `@font-face` rules for every bundled weight, files inlined, so a render never reaches for a hosted font. */
	readonly css: string;
	readonly family: string;
	/** The bundled files, as names in the tokens fonts folder (TTF; the WOFF2 sits beside each), with weight and style. */
	readonly files: TokenFontEntry["files"];
};

export type TokenPaths = {
	/** Absolute path of tokens.json. */
	readonly file: string;
	/** Absolute path of the folder with the font files tokens.json names. */
	readonly fonts: string;
};

/** One path from brand.identity.json, checked to stay inside the project and to exist, with the key to fix when it does not. */
const insideRoot = (repoRoot: string, key: string, value: string, kind: "file" | "directory"): string => {
	const absolute = path.resolve(repoRoot, value);
	const relative = path.relative(repoRoot, absolute);
	if (relative.startsWith("..") || path.isAbsolute(relative)) {
		throw new Error(`brand.identity.json: tokens.${key} "${value}" is outside the project. Use a path relative to ${repoRoot}.`);
	}
	const found = fs.existsSync(absolute) && (kind === "file" ? fs.statSync(absolute).isFile() : fs.statSync(absolute).isDirectory());
	if (!found) {
		throw new Error(
			`brand.identity.json: tokens.${key} "${value}" is not a ${kind} under ${repoRoot}. Set tokens.${key} in ${BRAND_DIR}/brand.identity.json (default "${key === "file" ? DEFAULT_TOKENS_FILE : DEFAULT_FONTS_DIR}").`
		);
	}
	return absolute;
};

/** The tokens.json and the fonts folder this project uses: `tokens` in brand.identity.json, else the stack's layout. */
export const tokenPaths = (repoRoot: string): TokenPaths => {
	const identityFile = path.join(repoRoot, BRAND_DIR, "brand.identity.json");
	const { tokens } = identitySchema.parse(readJson(identityFile));
	return {
		file: insideRoot(repoRoot, "file", tokens.file, "file"),
		fonts: insideRoot(repoRoot, "fonts", tokens.fonts, "directory"),
	};
};

/** The parsed tokens.json. */
const readTokens = (repoRoot: string): Tokens => readTokensFile(tokenPaths(repoRoot).file);

/** A font from tokens.json by its token name (`sans`, `mono`), never by a family name written in code. */
export const tokenFont = (repoRoot: string, key: string): TokenFont => {
	const tokens = readTokens(repoRoot);
	const font = tokens.font[key];
	if (!font) {
		throw new Error(`No font token "${key}" in tokens.json (${Object.keys(tokens.font).join(", ")}).`);
	}
	return { css: fontFacesOf(font, tokenPaths(repoRoot).fonts), family: font.family, files: font.files };
};

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"));

/** Where an identity's inputs are. Absolute paths; the mark is read from the identity file's folder. */
export type IdentityFiles = {
	readonly fontsDir: string;
	readonly identityFile: string;
	readonly tokensFile: string;
};

/** The identity of a project laid out like the stack's `docs/brand/` folder: paths from `brand.identity.json`'s `tokens` key. */
export const readIdentity = (repoRoot: string): Identity => {
	const paths = tokenPaths(repoRoot);
	return readIdentityFiles({
		fontsDir: paths.fonts,
		identityFile: path.join(repoRoot, BRAND_DIR, "brand.identity.json"),
		tokensFile: paths.file,
	});
};

/** The identity read from explicit files, with no assumption about the project's layout. */
export const readIdentityFiles = ({ fontsDir, identityFile, tokensFile }: IdentityFiles): Identity => {
	const config = identitySchema.parse(readJson(identityFile));
	const tokens = readTokensFile(tokensFile);
	const family = tokens.font[config.font];
	if (!family) {
		throw new Error(`brand.identity.json: font "${config.font}" is not in tokens.json (${Object.keys(tokens.font).join(", ")}).`);
	}
	const bold = lockupFontFile(family);
	if (!bold) {
		throw new Error(
			`tokens.json: font "${config.font}" has no normal-style .ttf or .otf file to draw the name with (opentype.js cannot read WOFF2).`
		);
	}
	const tone = (name: "dark" | "light"): IdentityColors => {
		const colors = tokens.color[name];
		const pick = (key: string): string => {
			const value = colors[key];
			if (!value) {
				throw new Error(`brand.identity.json: colour "${key}" is not in tokens.json (${Object.keys(colors).join(", ")}).`);
			}
			return value;
		};
		return {
			accent: pick(config.colors.accent),
			background: pick("background"),
			ink: pick(config.colors.text),
			...(config.colors.secondary && { secondary: pick(config.colors.secondary) }),
			...(config.colors.tertiary && { tertiary: pick(config.colors.tertiary) }),
		};
	};
	const markSvg = fs.readFileSync(path.join(path.dirname(identityFile), config.mark), "utf8");
	const used = usedRoles(markSvg);
	if (used.secondary && !config.colors.secondary) {
		throw new Error(`${config.mark} uses the secondary placeholder (#0000FF) but brand.identity.json has no colors.secondary.`);
	}
	if (used.tertiary && !config.colors.tertiary) {
		throw new Error(`${config.mark} uses the tertiary placeholder (#00FF00) but brand.identity.json has no colors.tertiary.`);
	}
	return {
		accentName: config.accentName,
		accentToken: config.colors.accent,
		dark: tone("dark"),
		fontToken: config.font,
		fontFile: path.join(fontsDir, bold.file),
		light: tone("light"),
		mark: markSvg,
		name: config.name,
	};
};
