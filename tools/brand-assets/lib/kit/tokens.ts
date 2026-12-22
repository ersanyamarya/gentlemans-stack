/**
 * Reading tokens.json and turning its fonts into CSS. Shared by the kit's `loadBrand`, the app loader (`lib/tokens.ts`) and
 * the identity reader, so there is one `tokens.json` schema and one `@font-face` form.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/** The font file types a token may name, with the data-URI type and the CSS `format()` of each. */
const FONT_TYPES: Readonly<Record<string, { readonly format: string; readonly mime: string }>> = {
	".otf": { format: "opentype", mime: "font/otf" },
	".ttf": { format: "truetype", mime: "font/ttf" },
	".woff2": { format: "woff2", mime: "font/woff2" },
};

/** The lower-case extension of a font file name, with its dot. */
const extensionOf = (file: string): string => path.extname(file).toLowerCase();

const fontFileSchema = z.object({
	file: z.string().refine((file) => extensionOf(file) in FONT_TYPES, { error: "A font file must end in .ttf, .otf or .woff2." }),
	style: z.enum(["normal", "italic"]).default("normal"),
	weight: z.union([
		z.number(),
		z
			.string()
			.regex(/^[1-9]\d{0,3}(?: [1-9]\d{0,3})?$/u, { error: "A weight is a number or a range of two numbers, such as 400 800." }),
	]),
});

/**
 * The shape of tokens.json: colour tokens per theme and font tokens with their bundled files. A file's `weight` is a
 * number, or a range such as `"400 800"` for a variable font; its `style` is `normal` (the default) or `italic`.
 */
export const tokensSchema = z.object({
	color: z.object({ dark: z.record(z.string(), z.string()), light: z.record(z.string(), z.string()) }),
	font: z.record(z.string(), z.object({ family: z.string(), files: z.array(fontFileSchema).min(1) })),
});

export type Tokens = z.infer<typeof tokensSchema>;

/** One font token: its CSS family and the bundled files (names in the fonts folder). */
export type TokenFontEntry = Tokens["font"][string];

/** One bundled font file of a token. */
export type TokenFontFile = TokenFontEntry["files"][number];

/** The heaviest weight a file covers: a number is itself, a range is its upper bound. */
export const heaviestWeight = ({ weight }: TokenFontFile): number =>
	typeof weight === "number" ? weight : Number(weight.split(" ").at(-1));

/** The file the brand name is drawn with: the heaviest normal-style TTF or OTF. opentype.js cannot read WOFF2. */
export const lockupFontFile = (font: TokenFontEntry): TokenFontFile | undefined =>
	font.files
		.filter(({ file, style }) => style === "normal" && extensionOf(file) !== ".woff2")
		.sort((a, b) => heaviestWeight(b) - heaviestWeight(a))[0];

/** Reads and validates a tokens.json. */
export const readTokensFile = (file: string): Tokens => tokensSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));

/** `@font-face` rules for every file of one font token, files inlined as base64, so a render never reaches for a hosted font. */
export const fontFacesOf = (font: TokenFontEntry, fontsDir: string): string =>
	font.files
		.map(({ file, style, weight }) => {
			const type = FONT_TYPES[extensionOf(file)];
			const data = fs.readFileSync(path.join(fontsDir, file)).toString("base64");
			return `@font-face{font-family:"${font.family}";font-style:${style};font-weight:${weight};src:url(data:${type?.mime};base64,${data}) format("${type?.format}")}`;
		})
		.join("\n");
