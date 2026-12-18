/**
 * Brand colours and the font, read from the project's tokens.json by token name. The font is embedded as base64 @font-face
 * rules built from the token's bundled files (the `tokens.fonts` folder of brand.identity.json), so a render never reaches for Google Fonts.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Identity } from "./brand/identity.ts";
import { tokenPaths } from "./brand/identity.ts";
import type { Config, Tone } from "./config.ts";

const tokensSchema = z.object({
	color: z.object({ dark: z.record(z.string(), z.string()), light: z.record(z.string(), z.string()) }),
	font: z.record(
		z.string(),
		z.object({ family: z.string(), files: z.array(z.object({ file: z.string(), weight: z.number() })).min(1) })
	),
});

/** Colours one ground needs. `accent` marks the key word of a headline. */
export type ToneColors = {
	readonly accent: string;
	readonly background: string;
	readonly body: string;
	readonly surface: string;
	readonly text: string;
};

export type Palette = Readonly<Record<Tone, ToneColors>>;

export type Brand = {
	/** `@font-face` rules for every bundled weight, files inlined. */
	readonly fontFaces: string;
	/** A CSS `font-family` value: the token's family, then system fallbacks. */
	readonly fontFamily: string;
	readonly palette: Palette;
};

/** Reads the palette and font the config names. A token name that does not exist fails with the names that do. */
export const loadBrand = (repoRoot: string, brand: Config["brand"], identity: Identity): Brand => {
	const paths = tokenPaths(repoRoot);
	// `brand.tokens` in an app's config points that app at another tokens file; the fonts folder stays the project's.
	const tokensPath = brand.tokens ? path.join(repoRoot, brand.tokens) : paths.file;
	const tokensFile = path.relative(repoRoot, tokensPath);
	const tokens = tokensSchema.parse(JSON.parse(fs.readFileSync(tokensPath, "utf8")));

	const colorOf = (tone: Tone, role: string, token: string): string => {
		const value = tokens.color[tone][token];
		if (!value) {
			throw new Error(
				`brand.colors.${role}: no color token "${token}" (${tone}) in ${tokensFile}. Known: ${Object.keys(tokens.color[tone]).join(", ")}.`
			);
		}
		return value;
	};
	const toneColors = (tone: Tone): ToneColors => ({
		accent: colorOf(tone, "accent", brand.colors.accent ?? identity.accentToken),
		background: colorOf(tone, "background", brand.colors.background),
		body: colorOf(tone, "body", brand.colors.body),
		surface: colorOf(tone, "surface", brand.colors.surface),
		text: colorOf(tone, "text", brand.colors.text),
	});

	const fontToken = brand.font ?? identity.fontToken;
	const font = tokens.font[fontToken];
	if (!font) {
		throw new Error(`brand.font: no font token "${fontToken}" in ${tokensFile}. Known: ${Object.keys(tokens.font).join(", ")}.`);
	}
	const fontFaces = font.files
		.map(({ file, weight }) => {
			const data = fs.readFileSync(path.join(paths.fonts, file)).toString("base64");
			return `@font-face{font-family:"${font.family}";font-style:normal;font-weight:${weight};src:url(data:font/ttf;base64,${data}) format("truetype")}`;
		})
		.join("\n");

	return {
		fontFaces,
		fontFamily: `"${font.family}", system-ui, sans-serif`,
		palette: { dark: toneColors("dark"), light: toneColors("light") },
	};
};
