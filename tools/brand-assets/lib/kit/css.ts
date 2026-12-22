/**
 * The brand as CSS for a card's HTML: the `@font-face` rules and the custom properties a layout reads with `var(--brand-*)`.
 * The names are public (see `renderCards` in `lib/kit.ts`); change them only in a major release.
 */
import type { Brand, Theme } from "../kit.ts";

const CAMEL_BOUNDARY = /(?<lower>[a-z0-9])(?<upper>[A-Z])/gu;
const HEAD_OPEN = /<head(?:\s[^>]*)?>/iu;
const DOCTYPE = /<!doctype[^>]*>/iu;

/** `textSecondary` becomes `text-secondary`, the form of a token name in a custom property. */
export const kebab = (token: string): string => token.replace(CAMEL_BOUNDARY, "$<lower>-$<upper>").toLowerCase();

const family = (name: string): string => `"${name}", system-ui, sans-serif`;

/** The brand's CSS for one theme: its `@font-face` rules, then one `:root` rule with every custom property. */
export const brandCss = ({ brand, theme }: { readonly brand: Brand; readonly theme: Theme }): string => {
	const { colors, roles } = brand.themes[theme];
	const properties: [string, string][] = [
		["--brand-accent", roles.accent],
		["--brand-background", roles.background],
		["--brand-ink", roles.ink],
	];
	if (roles.secondary) {
		properties.push(["--brand-secondary", roles.secondary]);
	}
	if (roles.tertiary) {
		properties.push(["--brand-tertiary", roles.tertiary]);
	}
	for (const [token, value] of Object.entries(colors)) {
		properties.push([`--brand-color-${kebab(token)}`, value]);
	}
	const main = brand.fonts[brand.font];
	if (main) {
		properties.push(["--brand-font", family(main.family)]);
	}
	for (const [token, font] of Object.entries(brand.fonts)) {
		properties.push([`--brand-font-${kebab(token)}`, family(font.family)]);
	}
	const rule = `:root{${properties.map(([name, value]) => `${name}:${value}`).join(";")}}`;
	return `${brand.fontFaces}\n${rule}`;
};

/**
 * Puts `css` in a `<style>` right after the opening `<head>` tag, so the layout's own styles come after it and win; else
 * after the `<!doctype>` (a `<style>` before it would switch Chromium to quirks mode); else at the start.
 */
export const injectCss = (html: string, css: string): string => {
	const style = `<style>${css}</style>`;
	for (const marker of [HEAD_OPEN, DOCTYPE]) {
		const match = marker.exec(html);
		if (match) {
			const end = match.index + match[0].length;
			return `${html.slice(0, end)}${style}${html.slice(end)}`;
		}
	}
	return `${style}${html}`;
};
