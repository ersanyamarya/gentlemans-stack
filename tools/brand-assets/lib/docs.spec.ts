/**
 * The README is the user manual, so its examples must be real. A code block whose fence carries `title="examples/<file>"` has to
 * equal that file byte for byte, every file in `examples/` has to appear in the README, and the example layouts have to run.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { consumerSchema } from "./brand/config.ts";
import type { Layout } from "./kit.ts";
import { loadBrand } from "./kit.ts";

const PACKAGE = path.resolve(import.meta.dirname, "..");
const STACK = path.resolve(PACKAGE, "../..");
const README = fs.readFileSync(path.join(PACKAGE, "README.md"), "utf8");
const MARKED_BLOCK = /```(?<lang>\w+) title="(?<file>examples\/[^"]+)"\n(?<body>[\s\S]*?)```/gu;
const JSON_BLOCK = /```json\n(?<body>[\s\S]*?)```/gu;
const TITLE_REQUIRED = /needs data\.title/u;

const marked = [...README.matchAll(MARKED_BLOCK)].map((match) => ({
	body: match.groups?.body ?? "",
	file: match.groups?.file ?? "",
}));

const brand = loadBrand({
	fontsDir: path.join(STACK, "ui-libs/design-tokens/fonts"),
	identityFile: path.join(STACK, "docs/brand/brand.identity.json"),
	tokensFile: path.join(STACK, "ui-libs/design-tokens/src/tokens.json"),
});

describe("README examples", () => {
	it("marks at least one block with an example file", () => {
		expect(marked.length).toBeGreaterThan(0);
	});

	it.each(marked)("shows $file exactly as it is in the package", ({ body, file }) => {
		expect(fs.existsSync(path.join(PACKAGE, file)), `${file} does not exist`).toBe(true);
		expect(body).toBe(fs.readFileSync(path.join(PACKAGE, file), "utf8"));
	});

	it("shows every file of examples/", () => {
		const shown = new Set(marked.map(({ file }) => file));
		const missing = fs
			.readdirSync(path.join(PACKAGE, "examples"))
			.map((name) => `examples/${name}`)
			.filter((file) => !shown.has(file));
		expect(missing).toEqual([]);
	});

	it("has only JSON blocks that parse", () => {
		const bodies = [...README.matchAll(JSON_BLOCK)].map((match) => match.groups?.body ?? "");
		expect(bodies.length).toBeGreaterThan(0);
		for (const body of bodies) {
			expect(() => JSON.parse(body), body.slice(0, 80)).not.toThrow();
		}
	});
});

describe("examples", () => {
	const html = async (module: string, data: unknown): Promise<string> => {
		const { default: layout } = (await import(`../examples/${module}`)) as { default: Layout };
		return await layout({
			brand: { ...brand.themes.dark, font: brand.font, fonts: brand.fonts, name: brand.name },
			data,
			dir: PACKAGE,
			size: { height: 630, scale: 2, width: 1200 },
			theme: "dark",
		});
	};

	it.each(["custom-layout.mjs", "custom-layout.ts"])(
		"%s draws the title and only the injected custom properties",
		async (module) => {
			const out = await html(module, { kicker: "Blog & news", title: "Hello <world>" });
			expect(out).toContain("<h1>Hello &lt;world&gt;</h1>");
			expect(out).toContain('<p class="kicker">Blog &amp; news</p>');
			expect(out).toContain(brand.themes.dark.lockup);
			expect(out).toContain("var(--brand-accent)");
			// Outside the lockup, which is drawn with explicit fills, the layout names no colour of the brand.
			expect(out.replace(brand.themes.dark.lockup, "")).not.toContain(brand.themes.dark.roles.accent);
		}
	);

	it.each(["custom-layout.mjs", "custom-layout.ts"])("%s says what it needs when the data is wrong", async (module) => {
		await expect(html(module, { kicker: "No title" })).rejects.toThrow(TITLE_REQUIRED);
	});

	it("brand.targets.example.json is a valid targets file with one card of each kind", () => {
		const parsed = consumerSchema.parse(
			JSON.parse(fs.readFileSync(path.join(PACKAGE, "examples/brand.targets.example.json"), "utf8"))
		);
		const kinds = (parsed.targets.cards ?? []).map(({ layout }) => (typeof layout === "string" ? layout : "module"));
		expect(kinds).toEqual(["text", "module", "phones"]);
	});
});
