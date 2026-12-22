/** Writing a card's PNG: the folder is created and the encoding is the caller's, as sharp's `png()` options. */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { PngEncoding } from "../kit.ts";

/** The encoding of a card that sets none: every pixel kept. */
export const DEFAULT_PNG: PngEncoding = { compressionLevel: 9 };

/** Encodes `data` (any image sharp reads) as a PNG at `file`, creating the folders above it. */
export const writePng = async ({
	data,
	file,
	png = DEFAULT_PNG,
}: {
	readonly data: Buffer;
	readonly file: string;
	readonly png?: PngEncoding;
}): Promise<void> => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	await sharp(data).png(png).toFile(file);
};
