import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bannerDocument } from "../banner.ts";
import { dataUri } from "../captures.ts";
import type { LayoutBrand, LayoutInput } from "../kit.ts";
import { loadBrand } from "../kit.ts";
import { phonesLayout } from "./phones.ts";

const STACK = path.resolve(import.meta.dirname, "../../../..");
const brand = loadBrand({
	fontsDir: path.join(STACK, "ui-libs/design-tokens/fonts"),
	identityFile: path.join(STACK, "docs/brand/brand.identity.json"),
	tokensFile: path.join(STACK, "ui-libs/design-tokens/src/tokens.json"),
});
const { dark } = brand.themes;
const layoutBrand: LayoutBrand = { ...dark, font: brand.font, fonts: brand.fonts, name: brand.name };

const folders: string[] = [];
afterAll(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { force: true, recursive: true });
	}
});

/** A folder with three small PNGs: a 40x80 capture in two themes and a 16x16 icon. */
const captures = async (): Promise<string> => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kit-phones-"));
	folders.push(dir);
	const png = (width: number, height: number, background: string): Promise<Buffer> =>
		sharp({ create: { background, channels: 3, height, width } })
			.png()
			.toBuffer();
	fs.writeFileSync(path.join(dir, "front.png"), await png(40, 80, "#ffffff"));
	fs.writeFileSync(path.join(dir, "back.png"), await png(40, 80, "#111111"));
	fs.writeFileSync(path.join(dir, "icon.png"), await png(16, 16, "#62f59d"));
	return dir;
};

const INVALID_DATA = /phones layout's data is not valid[\s\S]*front/u;
const MISSING_FRONT = /data\.front: .*nope\.png does not exist/u;
const MISSING_COLOUR = /data\.colors\.text: no colour token "ink2"/u;
const MISSING_FONT = /data\.font: no font token "serif"/u;

const DATA = { back: "back.png", front: "front.png", logo: "icon.png", title: "Plan the day,\n*one list at a time.*" };
const input = (folder: string, data: unknown = DATA): LayoutInput => ({
	brand: layoutBrand,
	data,
	dir: folder,
	size: { height: 630, scale: 2, width: 1200 },
	theme: "dark",
});

let dir = "";
beforeAll(async () => {
	dir = await captures();
});

describe("phones layout", () => {
	it("is the banner document the Play graphic uses, with the brand's colours and font", async () => {
		const colors = {
			accent: dark.roles.accent,
			background: dark.roles.background,
			body: dark.roles.ink,
			surface: dark.colors.surface as string,
			text: dark.roles.ink,
		};
		const expected = bannerDocument(
			{
				brand: { fontFaces: "", fontFamily: '"Inter", system-ui, sans-serif', palette: { dark: colors, light: colors } },
				brandName: brand.name,
			},
			{
				aspect: 2,
				back: dataUri(path.join(dir, "back.png")),
				front: dataUri(path.join(dir, "front.png")),
				height: 630,
				logoSrc: dataUri(path.join(dir, "icon.png")),
				title: DATA.title,
				width: 1200,
			}
		);
		expect(await phonesLayout(input(dir))).toBe(expected);
	});

	it("draws the title with its accent word and line break, and the brand's name upper-cased", async () => {
		const html = (await phonesLayout(input(dir))) as string;
		expect(html).toContain("Plan the day,<br>");
		expect(html).toContain(`<span style="color:${dark.roles.accent}">one list at a time.</span>`);
		expect(html).toContain(brand.name.toUpperCase().replace("\u2019", "'"));
	});

	it("scales with the width, and takes the name and the token choices from data", async () => {
		const html = (await phonesLayout({
			...input(dir, { ...DATA, colors: { accent: "info" }, font: "mono", name: "Todo" }),
			size: { height: 315, scale: 2, width: 600 },
		})) as string;
		expect(html).toContain("width:600px;height:315px");
		expect(html).toContain(`color:${dark.colors.info}`);
		expect(html).toContain('font-family:"JetBrains Mono", system-ui, sans-serif');
		expect(html).toContain("TODO");
	});

	it("resolves paths against dir and accepts absolute ones", async () => {
		const html = (await phonesLayout(
			input("/elsewhere", {
				...DATA,
				back: path.join(dir, "back.png"),
				front: path.join(dir, "front.png"),
				logo: path.join(dir, "icon.png"),
			})
		)) as string;
		expect(html).toContain("data:image/png;base64,");
	});

	it("names a missing capture, a bad field and a missing token", async () => {
		await expect(phonesLayout(input(dir, { ...DATA, front: "nope.png" }))).rejects.toThrow(MISSING_FRONT);
		await expect(phonesLayout(input(dir, { title: "T" }))).rejects.toThrow(INVALID_DATA);
		await expect(phonesLayout(input(dir, { ...DATA, colors: { text: "ink2" } }))).rejects.toThrow(MISSING_COLOUR);
		await expect(phonesLayout(input(dir, { ...DATA, font: "serif" }))).rejects.toThrow(MISSING_FONT);
	});
});
