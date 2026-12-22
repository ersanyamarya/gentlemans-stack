/**
 * Reading tokens.json and turning its fonts into CSS. Shared by the kit's `loadBrand`, the app loader (`lib/tokens.ts`) and
 * the identity reader, so there is one `tokens.json` schema and one `@font-face` form.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/** The shape of tokens.json: colour tokens per theme and font tokens with their bundled weights. */
export const tokensSchema = z.object({
	color: z.object({ dark: z.record(z.string(), z.string()), light: z.record(z.string(), z.string()) }),
	font: z.record(
		z.string(),
		z.object({ family: z.string(), files: z.array(z.object({ file: z.string(), weight: z.number() })).min(1) })
	),
});

export type Tokens = z.infer<typeof tokensSchema>;

/** One font token: its CSS family and the bundled weights (file names in the fonts folder). */
export type TokenFontEntry = Tokens["font"][string];

/** Reads and validates a tokens.json. */
export const readTokensFile = (file: string): Tokens => tokensSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));

/** `@font-face` rules for every weight of one font token, files inlined as base64, so a render never reaches for a hosted font. */
export const fontFacesOf = (font: TokenFontEntry, fontsDir: string): string =>
	font.files
		.map(({ file, weight }) => {
			const data = fs.readFileSync(path.join(fontsDir, file)).toString("base64");
			return `@font-face{font-family:"${font.family}";font-style:normal;font-weight:${weight};src:url(data:font/ttf;base64,${data}) format("truetype")}`;
		})
		.join("\n");
