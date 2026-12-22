import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { encodePng } from "./png.ts";

/** Byte 25 of a PNG is the colour type of its header: 3 is a palette, 2 is RGB, 6 is RGBA. */
const COLOUR_TYPE = 25;
const PALETTE = 3;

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

describe("encodePng", () => {
	it("keeps every pixel by default", async () => {
		const data = await gradient();
		const png = await encodePng({ data });
		expect(png[COLOUR_TYPE]).not.toBe(PALETTE);
		expect((await sharp(png).raw().toBuffer()).equals(await sharp(data).raw().toBuffer())).toBe(true);
	});

	it("passes sharp's options through: effort alone writes a palette PNG", async () => {
		const png = await encodePng({ data: await gradient(), png: { compressionLevel: 9, effort: 10 } });
		expect(png[COLOUR_TYPE]).toBe(PALETTE);
	});

	it("scales to the given size", async () => {
		const png = await encodePng({ data: await gradient(), resize: { height: 16, width: 32 } });
		const { height, width } = await sharp(png).metadata();
		expect({ height, width }).toEqual({ height: 16, width: 32 });
	});
});
