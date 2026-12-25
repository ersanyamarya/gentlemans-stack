import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadBrand } from "../kit.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
const STACK_FILES = {
	fontsDir: path.join(STACK, "ui-libs/design-tokens/fonts"),
	identityFile: path.join(STACK, "docs/brand/brand.identity.json"),
	tokensFile: path.join(STACK, "ui-libs/design-tokens/src/tokens.json"),
};
const SQUARE_MARK =
	'<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z" fill="#000000"/><rect fill="#FF0000" height="2" width="10"/></svg>';
const FONT_FACE = /@font-face\{font-family:"Inter";font-style:normal;font-weight:700;/u;

const folders: string[] = [];

/** A project that is not laid out like the stack: serif only, no `border` or `textSecondary` token, files in odd places. */
const serifProject = (identity: Record<string, unknown>) => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-brand-"));
	folders.push(root);
	fs.mkdirSync(path.join(root, "fonts"));
	fs.copyFileSync(path.join(STACK_FILES.fontsDir, "Inter-Bold.ttf"), path.join(root, "fonts/Serif-Bold.ttf"));
	const colors = { accent: "#c026d3", background: "#101010", ink: "#f5f5f5" };
	fs.writeFileSync(
		path.join(root, "tokens.json"),
		JSON.stringify({
			color: { dark: colors, light: { ...colors, background: "#ffffff", ink: "#111111" } },
			font: { serif: { family: "Newsreader", files: [{ file: "Serif-Bold.ttf", weight: 700 }] } },
		})
	);
	fs.writeFileSync(path.join(root, "mark.svg"), SQUARE_MARK);
	fs.writeFileSync(
		path.join(root, "identity.json"),
		JSON.stringify({ colors: { accent: "accent", text: "ink" }, font: "serif", mark: "mark.svg", name: "Folio Works", ...identity })
	);
	return {
		fontsDir: path.join(root, "fonts"),
		identityFile: path.join(root, "identity.json"),
		tokensFile: path.join(root, "tokens.json"),
	};
};

afterEach(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { force: true, recursive: true });
	}
});

describe("loadBrand", () => {
	it("reads the stack's brand, both themes, read-only", () => {
		const brand = loadBrand(STACK_FILES);
		expect(brand.name).toBe("Gentleman's Stack");
		expect(brand.font).toBe("sans");
		expect(Object.keys(brand.fonts)).toEqual(["emoji", "sans", "mono"]);
		expect(brand.fonts.sans).toEqual({ family: "Inter" });
		expect(brand.fontFaces).toMatch(FONT_FACE);
		for (const theme of ["dark", "light"] as const) {
			const { colors, lockup, mark, roles } = brand.themes[theme];
			expect(roles.accent).toBe(colors.ring);
			expect(roles.ink).toBe(colors.text);
			expect(roles.background).toBe(colors.background);
			expect(lockup.startsWith("<svg")).toBe(true);
			expect(lockup).toContain(roles.accent);
			expect(mark).toContain(`fill="${roles.accent}"`);
			expect(mark).not.toContain('fill="#000000"');
		}
		expect(brand.mark).toContain("#FF0000");
	});

	it("loads a project whose tokens are shaped differently from the stack's", () => {
		const brand = loadBrand(serifProject({}));
		expect(brand.name).toBe("Folio Works");
		expect(brand.font).toBe("serif");
		expect(brand.fonts).toEqual({ serif: { family: "Newsreader" } });
		expect(brand.themes.dark.roles).toEqual({ accent: "#c026d3", background: "#101010", ink: "#f5f5f5" });
		expect(brand.themes.light.roles.background).toBe("#ffffff");
		expect(brand.themes.dark.colors.border).toBeUndefined();
	});

	it("names the known tokens when the identity points at one that does not exist", () => {
		expect(() => loadBrand(serifProject({ colors: { accent: "missing", text: "ink" } }))).toThrow("accent, background, ink");
		expect(() => loadBrand(serifProject({ font: "sans" }))).toThrow("(serif)");
	});

	it("rejects a mark that is not a square", () => {
		const files = serifProject({});
		fs.writeFileSync(path.join(path.dirname(files.identityFile), "mark.svg"), SQUARE_MARK.replace("0 0 10 10", "0 0 20 10"));
		expect(() => loadBrand(files)).toThrow("must be a square");
	});
});
