import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readIdentityFiles } from "../brand/identity.ts";
import { fontFacesOf, heaviestWeight, lockupFontFile, tokensSchema } from "./tokens.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
const INTER = path.join(STACK, "ui-libs/design-tokens/fonts/Inter-Bold.ttf");
const SQUARE_MARK =
	'<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z" fill="#000000"/><rect fill="#FF0000" height="2" width="10"/></svg>';

const WEIGHT_ERROR = /range of two numbers/u;
const FILE_ERROR = /\.ttf, \.otf or \.woff2/u;
const ROMAN_START = /^@font-face\{font-family:"Newsreader";font-style:normal;font-weight:400 800;src:url\(data:font\/ttf;base64,/u;
const ROMAN_END = /format\("truetype"\)\}$/u;
const ITALIC_FACE = /font-style:italic;font-weight:400 800;src:url\(data:font\/otf;base64,.*format\("opentype"\)\}$/u;
const WOFF2_FACE = /font-weight:400;src:url\(data:font\/woff2;base64,.*format\("woff2"\)\}$/u;
const NO_LOCKUP_FONT = /font "serif" has no normal-style \.ttf or \.otf file/u;

const folders: string[] = [];

afterEach(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { force: true, recursive: true });
	}
});

const font = (files: readonly Record<string, unknown>[]) => {
	const entry = tokensSchema.parse({
		color: { dark: {}, light: {} },
		font: { serif: { family: "Newsreader", files } },
	}).font.serif;
	if (!entry) {
		throw new Error("the serif token did not parse");
	}
	return entry;
};

/** A fonts folder with `names` (each a copy of one real TTF, which is enough for base64) and its tokens and identity. */
const project = (names: readonly string[], files: readonly Record<string, unknown>[]) => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-tokens-"));
	folders.push(root);
	fs.mkdirSync(path.join(root, "fonts"));
	for (const name of names) {
		fs.copyFileSync(INTER, path.join(root, "fonts", name));
	}
	const colors = { accent: "#c026d3", background: "#101010", ink: "#f5f5f5" };
	fs.writeFileSync(
		path.join(root, "tokens.json"),
		JSON.stringify({ color: { dark: colors, light: colors }, font: { serif: { family: "Newsreader", files } } })
	);
	fs.writeFileSync(path.join(root, "mark.svg"), SQUARE_MARK);
	fs.writeFileSync(
		path.join(root, "identity.json"),
		JSON.stringify({ colors: { accent: "accent", text: "ink" }, font: "serif", mark: "mark.svg", name: "Folio Works" })
	);
	return {
		fontsDir: path.join(root, "fonts"),
		identityFile: path.join(root, "identity.json"),
		tokensFile: path.join(root, "tokens.json"),
	};
};

describe("font token files", () => {
	it("keeps a numeric weight and defaults the style to normal", () => {
		const [file] = font([{ file: "A.ttf", weight: 700 }]).files;
		expect(file).toEqual({ file: "A.ttf", style: "normal", weight: 700 });
	});

	it("accepts a weight range for a variable font", () => {
		expect(font([{ file: "A.ttf", weight: "400 800" }]).files[0]?.weight).toBe("400 800");
	});

	it("rejects a weight that is not a number or a range", () => {
		expect(() => font([{ file: "A.ttf", weight: "bold" }])).toThrow(WEIGHT_ERROR);
		expect(() => font([{ file: "A.ttf", weight: "400-800" }])).toThrow(WEIGHT_ERROR);
	});

	it("rejects a file type the kit cannot embed, and a style it does not know", () => {
		expect(() => font([{ file: "A.woff", weight: 400 }])).toThrow(FILE_ERROR);
		expect(() => font([{ file: "A.ttf", style: "oblique", weight: 400 }])).toThrow();
	});

	it("counts a range as its upper bound", () => {
		const [range] = font([{ file: "A.ttf", weight: "400 800" }]).files;
		expect(range && heaviestWeight(range)).toBe(800);
	});
});

describe("fontFacesOf", () => {
	it("writes the range, the italic style and the type of each extension", () => {
		const { fontsDir } = project(["Roman.ttf", "Italic.otf", "Web.woff2"], []);
		const css = fontFacesOf(
			font([
				{ file: "Roman.ttf", weight: "400 800" },
				{ file: "Italic.otf", style: "italic", weight: "400 800" },
				{ file: "Web.woff2", weight: 400 },
			]),
			fontsDir
		).split("\n");
		expect(css).toHaveLength(3);
		expect(css[0]).toMatch(ROMAN_START);
		expect(css[0]).toMatch(ROMAN_END);
		expect(css[1]).toMatch(ITALIC_FACE);
		expect(css[2]).toMatch(WOFF2_FACE);
	});
});

describe("lockupFontFile", () => {
	it("picks the heaviest normal-style TTF or OTF, never italic or WOFF2", () => {
		const picked = lockupFontFile(
			font([
				{ file: "Light.ttf", weight: 300 },
				{ file: "Italic.ttf", style: "italic", weight: 900 },
				{ file: "Web.woff2", weight: 900 },
				{ file: "Variable.otf", weight: "400 700" },
			])
		);
		expect(picked?.file).toBe("Variable.otf");
	});

	it("is undefined when there is none", () => {
		expect(lockupFontFile(font([{ file: "Web.woff2", weight: 400 }]))).toBeUndefined();
	});
});

describe("readIdentityFiles", () => {
	it("draws the name with the heaviest normal-style file", () => {
		const files = project(
			["Light.ttf", "Bold.ttf"],
			[
				{ file: "Light.ttf", weight: 300 },
				{ file: "Bold.ttf", weight: 700 },
			]
		);
		expect(path.basename(readIdentityFiles(files).fontFile)).toBe("Bold.ttf");
	});

	it("names the font token when no file can draw the name", () => {
		const files = project(
			["Web.woff2", "Italic.ttf"],
			[
				{ file: "Web.woff2", weight: 400 },
				{ file: "Italic.ttf", style: "italic", weight: 400 },
			]
		);
		expect(() => readIdentityFiles(files)).toThrow(NO_LOCKUP_FONT);
	});
});
