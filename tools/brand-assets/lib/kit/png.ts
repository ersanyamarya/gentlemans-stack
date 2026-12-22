/** Encoding a card's PNG: the encoding is the caller's, as sharp's `png()` options. */
import sharp from "sharp";
import type { PngEncoding } from "../kit.ts";

/** The encoding of a card that sets none: every pixel kept. */
export const DEFAULT_PNG: PngEncoding = { compressionLevel: 9 };

/**
 * Encodes `data` (any image sharp reads) as a PNG. With `resize` it is first scaled to that size with lanczos3, which is how
 * a supersampled screenshot becomes the card's size.
 */
export const encodePng = async ({
	data,
	png = DEFAULT_PNG,
	resize,
}: {
	readonly data: Buffer;
	readonly png?: PngEncoding;
	readonly resize?: { readonly height: number; readonly width: number };
}): Promise<Buffer> => {
	const image = sharp(data);
	return await (resize ? image.resize(resize.width, resize.height, { kernel: "lanczos3" }) : image).png(png).toBuffer();
};
