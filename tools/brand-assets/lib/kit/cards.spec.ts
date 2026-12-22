import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { afterEach, describe, expect, it, it as test } from "vitest";
import type { Layout } from "../kit.ts";
import { loadBrand, renderCards } from "../kit.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
const brand = loadBrand({
	fontsDir: path.join(STACK, "ui-libs/design-tokens/fonts"),
	identityFile: path.join(STACK, "docs/brand/brand.identity.json"),
	tokensFile: path.join(STACK, "ui-libs/design-tokens/src/tokens.json"),
});
const INVALID_LAYOUT = /Card a\.png is not valid:[\s\S]*layout/u;
const UNNAMED = /Card #1 is not valid/u;
const SAME_FILE = /Two cards write the same file: .*a\.png/u;
const NO_MODULE = /Card a\.png: cannot load the layout .*nope\.mjs/u;
const ACCENT = brand.themes.dark.roles.accent;

const folders: string[] = [];
const tempFolder = (): string => {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), "kit-cards-"));
	folders.push(folder);
	return folder;
};
afterEach(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { force: true, recursive: true });
	}
});

/** A layout that fills the page with the injected accent custom property. */
const accentLayout: Layout = ({ size }) =>
	`<!doctype html><html><head></head><body style="margin:0;width:${size.width}px;height:${size.height}px;background:var(--brand-accent)"></body></html>`;

// Rendering needs Chromium (`pnpm nx run brand-assets:install-browser`); without it these cases are skipped, not failed.
const hasChromium = fs.existsSync(chromium.executablePath());

describe("renderCards input checks", () => {
	it("rejects an invalid card before starting a browser, naming it", async () => {
		const dir = tempFolder();
		await expect(renderCards({ brand, cards: [{ file: "a.png", layout: "carousel" } as never], dir })).rejects.toThrow(
			INVALID_LAYOUT
		);
		await expect(renderCards({ brand, cards: [{ layout: "text" } as never], dir })).rejects.toThrow(UNNAMED);
	});

	it("rejects two cards that write one file, even spelt differently", async () => {
		const dir = tempFolder();
		const cards = [
			{ file: "a.png", layout: accentLayout },
			{ file: "./sub/../a.png", layout: accentLayout },
		];
		await expect(renderCards({ brand, cards, dir })).rejects.toThrow(SAME_FILE);
	});

	it("fails on a layout module that cannot be loaded, before any browser starts", async () => {
		await expect(
			renderCards({ brand, cards: [{ file: "a.png", layout: { module: "./nope.mjs" } }], dir: tempFolder() })
		).rejects.toThrow(NO_MODULE);
	});
});

describe.skipIf(!hasChromium)("renderCards", () => {
	test("draws a function layout with the injected custom properties and writes a PNG of the card's size", async () => {
		const dir = tempFolder();
		const [file] = await renderCards({
			brand,
			cards: [{ file: "out/og.png", layout: accentLayout, size: { height: 63, width: 120 } }],
			dir,
		});
		expect(file).toBe(path.join(dir, "out/og.png"));
		const image = sharp(file);
		expect(await image.metadata()).toMatchObject({ height: 63, width: 120 });
		const [red, green, blue] = [...(await image.raw().toBuffer()).subarray(0, 3)];
		const hex = `#${[red, green, blue].map((channel) => (channel ?? 0).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
		expect(hex).toBe(ACCENT.toUpperCase());
	}, 60_000);

	test("uses the Open Graph size by default and the light theme when asked", async () => {
		const dir = tempFolder();
		const [dark, light] = await renderCards({
			brand,
			cards: [
				{
					file: "dark.png",
					layout: ({ size }) =>
						`<body style="margin:0;width:${size.width}px;height:${size.height}px;background:var(--brand-background)">`,
				},
				{
					file: "light.png",
					layout: ({ theme }) => `<body style="margin:0;width:10px;height:10px;background:var(--brand-background)">${theme}`,
					size: { height: 10, width: 10 },
					theme: "light",
				},
			],
			dir,
		});
		expect(await sharp(dark).metadata()).toMatchObject({ height: 630, width: 1200 });
		const pixel = async (file: string | undefined): Promise<readonly number[]> => [
			...(await sharp(file).raw().toBuffer()).subarray(0, 3),
		];
		const hexOf = (value: string): readonly number[] => [1, 3, 5].map((at) => Number.parseInt(value.slice(at, at + 2), 16));
		expect(await pixel(dark)).toEqual(hexOf(brand.themes.dark.roles.background));
		expect(await pixel(light)).toEqual(hexOf(brand.themes.light.roles.background));
	}, 60_000);

	test("draws the built-in text layout", async () => {
		const dir = tempFolder();
		const [file] = await renderCards({
			brand,
			cards: [
				{
					data: { eyebrow: "Eyebrow", headline: "Hello" },
					file: "text.png",
					layout: "text",
					size: { height: 315, scale: 1, width: 600 },
				},
			],
			dir,
		});
		expect(await sharp(file).metadata()).toMatchObject({ height: 315, width: 600 });
	}, 60_000);

	test("passes the png options through, so effort writes a palette", async () => {
		const dir = tempFolder();
		const [file] = await renderCards({
			brand,
			cards: [{ file: "p.png", layout: accentLayout, png: { compressionLevel: 9, effort: 10 }, size: { height: 20, width: 20 } }],
			dir,
		});
		expect(fs.readFileSync(file as string)[25]).toBe(3);
	}, 60_000);

	test("names the card when its layout throws or returns no HTML", async () => {
		const dir = tempFolder();
		const throwing: Layout = () => {
			throw new Error("no headline");
		};
		await expect(renderCards({ brand, cards: [{ file: "t.png", layout: throwing }], dir })).rejects.toThrow(
			"Card t.png: the layout failed: no headline"
		);
		await expect(renderCards({ brand, cards: [{ file: "r.png", layout: (() => 42) as never }], dir })).rejects.toThrow(
			"Card r.png: the layout returned number, not an HTML string."
		);
	}, 60_000);

	test("loads a layout module from dir and gives it the card's data", async () => {
		const dir = tempFolder();
		fs.writeFileSync(
			path.join(dir, "layout.mjs"),
			// biome-ignore lint/suspicious/noTemplateCurlyInString: the text of a layout file, not a template
			'export default ({ data, size }) => `<body style="margin:0;width:${size.width}px;height:${size.height}px;background:${data.color}">`;\n'
		);
		const [file] = await renderCards({
			brand,
			cards: [{ data: { color: "#ff0000" }, file: "m.png", layout: { module: "./layout.mjs" }, size: { height: 8, width: 8 } }],
			dir,
		});
		expect([...(await sharp(file).raw().toBuffer()).subarray(0, 3)]).toEqual([255, 0, 0]);
	}, 60_000);
});
