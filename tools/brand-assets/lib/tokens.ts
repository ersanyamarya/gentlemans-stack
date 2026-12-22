/**
 * Brand colours and the font, read from the project's tokens.json by token name. The font is embedded as base64 @font-face
 * rules built from the token's bundled files (the `tokens.fonts` folder of brand.identity.json), so a render never reaches for Google Fonts.
 */
import path from "node:path";
import type { Identity } from "./brand/identity.ts";
import { tokenPaths } from "./brand/identity.ts";
import type { Config, Tone } from "./config.ts";
import { fontFacesOf, readTokensFile } from "./kit/tokens.ts";

/** Colours one ground needs. `accent` marks the key word of a headline; `ink` is the mark's black shapes. */
export type ToneColors = {
	readonly accent: string;
	readonly background: string;
	readonly body: string;
	readonly ink?: string;
	readonly surface: string;
	readonly text: string;
	readonly secondary?: string;
	readonly tertiary?: string;
};

export type Palette = Readonly<{ dark: ToneColors; light: ToneColors }>;

/** What the CLI's apps draw with: the palette and font a config names. The kit's `Brand` is the whole brand for other projects. */
export type AppBrand = {
	/** `@font-face` rules for every bundled weight, files inlined. */
	readonly fontFaces: string;
	/** A CSS `font-family` value: the token's family, then system fallbacks. */
	readonly fontFamily: string;
	readonly palette: Palette;
};

/** Reads the palette and font the config names. A token name that does not exist fails with the names that do. */
export const loadAppBrand = (repoRoot: string, brand: Config["brand"], identity: Identity): AppBrand => {
	const paths = tokenPaths(repoRoot);
	// `brand.tokens` in an app's config points that app at another tokens file; the fonts folder stays the project's.
	const tokensPath = brand.tokens ? path.join(repoRoot, brand.tokens) : paths.file;
	const tokensFile = path.relative(repoRoot, tokensPath);
	const tokens = readTokensFile(tokensPath);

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

	return {
		fontFaces: fontFacesOf(font, paths.fonts),
		fontFamily: `"${font.family}", system-ui, sans-serif`,
		palette: { dark: toneColors("dark"), light: toneColors("light") },
	};
};
