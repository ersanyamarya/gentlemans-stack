import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { writePng } from "./png.ts";

/** Byte 25 of a PNG is the colour type of its header: 3 is a palette, 2 is RGB, 6 is RGBA. */
const COLOUR_TYPE = 25;
const PALETTE = 3;

const folders: string[] = [];

const tempFolder = (): string => {
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), "kit-png-"));
	folders.push(folder);
	return folder;
};

/** A small image with a gradient, so that a palette cannot hold it unchanged. */
const gradient = (): Promise<Buffer> =>
	sharp({ create: { background: "#123456", channels: 3, height: 64, width: 64 } })
		.composite([
			{
				input: Buffer.from(
					'<svg width="64" height="64"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/></svg>'
				),
			},
		])
		.png()
		.toBuffer();

afterEach(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { force: true, recursive: true });
	}
});

describe("writePng", () => {
	it("creates the folders above the file", async () => {
		const file = path.join(tempFolder(), "a/b/card.png");
		await writePng({ data: await gradient(), file });
		expect(fs.existsSync(file)).toBe(true);
	});

	it("keeps every pixel by default", async () => {
		const file = path.join(tempFolder(), "card.png");
		const data = await gradient();
		await writePng({ data, file });
		expect(fs.readFileSync(file)[COLOUR_TYPE]).not.toBe(PALETTE);
		expect((await sharp(file).raw().toBuffer()).equals(await sharp(data).raw().toBuffer())).toBe(true);
	});

	it("passes sharp's options through: effort alone writes a palette PNG", async () => {
		const file = path.join(tempFolder(), "card.png");
		await writePng({ data: await gradient(), file, png: { compressionLevel: 9, effort: 10 } });
		expect(fs.readFileSync(file)[COLOUR_TYPE]).toBe(PALETTE);
	});
});
