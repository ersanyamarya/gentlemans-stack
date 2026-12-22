import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadBrand } from "../kit.ts";
import { brandCss, injectCss, kebab } from "./css.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
const brand = loadBrand({
	fontsDir: path.join(STACK, "ui-libs/design-tokens/fonts"),
	identityFile: path.join(STACK, "docs/brand/brand.identity.json"),
	tokensFile: path.join(STACK, "ui-libs/design-tokens/src/tokens.json"),
});

/** The value of one custom property in a rule. */
const property = (css: string, name: string): string | undefined => new RegExp(`${name}:([^;}]*)`, "u").exec(css)?.[1];

describe("kebab", () => {
	it("turns a token name into the form used in a custom property", () => {
		expect(kebab("textSecondary")).toBe("text-secondary");
		expect(kebab("onDangerContainer")).toBe("on-danger-container");
		expect(kebab("ring")).toBe("ring");
	});
});

describe("brandCss", () => {
	for (const theme of ["dark", "light"] as const) {
		it(`has every documented property for the ${theme} theme`, () => {
			const css = brandCss({ brand, theme });
			const { colors, roles } = brand.themes[theme];
			expect(property(css, "--brand-accent")).toBe(roles.accent);
			expect(property(css, "--brand-background")).toBe(roles.background);
			expect(property(css, "--brand-ink")).toBe(roles.ink);
			for (const [token, value] of Object.entries(colors)) {
				expect(property(css, `--brand-color-${kebab(token)}`)).toBe(value);
			}
			expect(property(css, "--brand-font")).toBe('"Inter", system-ui, sans-serif');
			expect(property(css, "--brand-font-sans")).toBe('"Inter", system-ui, sans-serif');
			expect(property(css, "--brand-font-mono")).toBe('"JetBrains Mono", system-ui, sans-serif');
			expect(css).toContain('@font-face{font-family:"Inter"');
		});
	}

	it("differs between the themes and omits roles the identity does not name", () => {
		const dark = brandCss({ brand, theme: "dark" });
		const light = brandCss({ brand, theme: "light" });
		expect(property(dark, "--brand-background")).not.toBe(property(light, "--brand-background"));
		expect(dark).not.toContain("--brand-secondary");
		expect(dark).not.toContain("--brand-tertiary");
	});
});

describe("injectCss", () => {
	it("goes right after the opening head tag, before the layout's own styles", () => {
		const html = injectCss("<!doctype html><html><head><style>a{}</style></head><body></body></html>", "x{}");
		expect(html).toContain("<head><style>x{}</style><style>a{}</style>");
	});

	it("goes after the doctype when there is no head, never before it", () => {
		const html = injectCss("<!DOCTYPE html><body>hi</body>", "x{}");
		expect(html).toBe("<!DOCTYPE html><style>x{}</style><body>hi</body>");
	});

	it("goes at the start of a fragment", () => {
		expect(injectCss("<div>hi</div>", "x{}")).toBe("<style>x{}</style><div>hi</div>");
	});
});
