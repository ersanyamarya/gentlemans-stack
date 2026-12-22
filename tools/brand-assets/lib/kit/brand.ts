/**
 * The kit's `loadBrand`: the identity, the tokens and the fonts read from explicit files, with no assumption about the
 * project's folder layout. The public, documented entry is `loadBrand` in `lib/kit.ts`; this is its body.
 */

import type { IdentityFiles } from "../brand/identity.ts";
import { readIdentityFiles } from "../brand/identity.ts";
import { buildLockup, lockupInline } from "../brand/lockup.ts";
import { recolor } from "../brand/mark.ts";
import type { Brand, BrandFont, BrandTheme, Theme } from "../kit.ts";
import { fontFacesOf, readTokensFile } from "./tokens.ts";

/** Reads the brand from `identityFile`, `tokensFile` and `fontsDir`. */
export const readBrand = ({ fontsDir, identityFile, tokensFile }: IdentityFiles): Brand => {
	const identity = readIdentityFiles({ fontsDir, identityFile, tokensFile });
	const tokens = readTokensFile(tokensFile);
	const lockup = buildLockup(identity);

	const theme = (name: Theme): BrandTheme => {
		const roles = identity[name];
		return {
			colors: tokens.color[name],
			lockup: lockupInline(lockup, roles),
			mark: recolor(identity.mark, roles),
			roles,
		};
	};

	const fonts: Record<string, BrandFont> = {};
	for (const [token, font] of Object.entries(tokens.font)) {
		fonts[token] = { family: font.family };
	}

	return {
		font: identity.fontToken,
		fontFaces: Object.values(tokens.font)
			.map((font) => fontFacesOf(font, fontsDir))
			.join("\n"),
		fonts,
		mark: identity.mark,
		name: identity.name,
		themes: { dark: theme("dark"), light: theme("light") },
	};
};
