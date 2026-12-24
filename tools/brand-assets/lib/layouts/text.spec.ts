import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { LayoutBrand, LayoutInput } from "../kit.ts";
import { loadBrand } from "../kit.ts";
import { textLayout } from "./text.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
// A fixed brand and tokens: renaming or rebranding a project must not change the snapshot.
const FIXTURE = path.join(import.meta.dirname, "fixtures");
const brand = loadBrand({
	fontsDir: path.join(STACK, "ui-libs/design-tokens/fonts"),
	identityFile: path.join(FIXTURE, "brand.identity.json"),
	tokensFile: path.join(FIXTURE, "tokens.json"),
});
const TEXT_INVALID = /text layout's data is not valid[\s\S]*headline/u;
const NO_SUBTITLE = /subtitle/u;
const NO_MONO = /data\.fonts\.mono: no font token "code"\. Known: sans, mono/u;
const NO_BORDER = /data\.colors\.border: no colour token "line"/u;
const NO_MUTED = /data\.colors\.muted: no colour token "quiet"/u;
const SNAPSHOT = fs.readFileSync(path.join(import.meta.dirname, "__snapshots__/text-docs.txt"), "utf8");

const layoutBrand = (override: Partial<LayoutBrand> = {}): LayoutBrand => ({
	...brand.themes.dark,
	font: brand.font,
	fonts: brand.fonts,
	name: brand.name,
	...override,
});
const input = (data: unknown, override: Partial<LayoutInput> = {}): LayoutInput => ({
	brand: layoutBrand(),
	data,
	dir: "/project",
	size: { height: 630, scale: 2, width: 1200 },
	theme: "dark",
	...override,
});
const DOCS_DATA = {
	address: "a.example",
	eyebrow: "Vibing with values",
	facts: "web · mobile · APIs · sign-in · admin · workspaces",
	headline: "Good manners for AI-native code.",
};
const html = (data: unknown, override?: Partial<LayoutInput>): string => textLayout(input(data, override)) as string;

describe("text layout", () => {
	it("draws the whole card from the brand and the data", () => {
		// The snapshot is the layout's HTML without its @font-face rules (the kit injects those). Changing the layout
		// changes every project's cards: update it on purpose.
		expect(html(DOCS_DATA)).toBe(SNAPSHOT);
	});

	it("needs a headline and nothing else", () => {
		expect(() => html({})).toThrow(TEXT_INVALID);
		const bare = html({ headline: "Only this" });
		expect(bare).toContain('<h1 class="headline">Only this</h1>');
		expect(bare).not.toContain('class="eyebrow"');
		expect(bare).not.toContain('class="foot"');
	});

	it("draws a footer with only one side", () => {
		const onlyAddress = html({ address: "a.example", headline: "H" });
		expect(onlyAddress).toContain('<div class="foot"><span></span><span class="signal">a.example</span></div>');
	});

	it("rejects a field it does not know", () => {
		expect(() => html({ headline: "H", subtitle: "S" })).toThrow(NO_SUBTITLE);
	});

	it("draws text as text, not as markup", () => {
		expect(html({ headline: "A <b>&</b> B" })).toContain("A &lt;b&gt;&amp;&lt;/b&gt; B");
	});

	it("scales every length with the width", () => {
		const half = html({ headline: "H" }, { size: { height: 315, scale: 2, width: 600 } });
		expect(half).toContain("width:600px;height:315px");
		expect(half).toContain("padding:36px 40px");
		expect(half).toContain("font-size:46px");
	});

	it("names a font or colour token that does not exist", () => {
		expect(() => html({ fonts: { mono: "code" }, headline: "H" })).toThrow(NO_MONO);
		expect(() => html({ colors: { border: "line" }, headline: "H" })).toThrow(NO_BORDER);
		expect(() => html({ colors: { muted: "quiet" }, headline: "H" })).toThrow(NO_MUTED);
	});

	it("takes the named tokens", () => {
		const out = html({ colors: { muted: "info" }, fonts: { mono: "sans" }, headline: "H", eyebrow: "E" });
		expect(out).toContain(`color:${brand.themes.dark.colors.info}`);
		expect(out).toContain('.eyebrow{font-family:"Inter"');
	});

	it("falls back to the brand's font and colours when the tokens are missing", () => {
		const { border: _border, textSecondary: _muted, ...colors } = brand.themes.dark.colors;
		const { mono: _mono, ...fonts } = brand.fonts;
		const out = html({ eyebrow: "E", facts: "F", headline: "H" }, { brand: layoutBrand({ colors, fonts, font: "sans" }) });
		expect(out).toContain('.eyebrow{font-family:"Inter"');
		expect(out).toContain(`color:${brand.themes.dark.roles.ink}}`);
		expect(out).toContain(`color-mix(in srgb, ${brand.themes.dark.roles.ink} 20%, transparent)`);
	});

	it("uses the card's theme", () => {
		const light = html({ headline: "H" }, { brand: layoutBrand(brand.themes.light), theme: "light" });
		expect(light).toContain(`background:${brand.themes.light.roles.background}`);
	});
});
