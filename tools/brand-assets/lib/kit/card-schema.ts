/**
 * The shape of a card, as `brand.targets.json` writes it (`cardEntry`) and as `renderCards` takes it (`runtimeCard`, which
 * also allows a layout function). Both are strict: a misspelt field fails, naming it.
 */
import { z } from "zod";
import type { Layout } from "../kit.ts";

/** The layouts that ship with the package. */
export const BUILT_IN_LAYOUTS = ["phones", "text"] as const;

const colours = z.number().int().min(2).max(256).optional();

/** The options of sharp's `png()`. They are passed through, so what sharp documents for them applies. */
export const pngOptionsSchema = z.strictObject({
	adaptiveFiltering: z.boolean().optional(),
	colors: colours,
	colours,
	compressionLevel: z.number().int().min(0).max(9).optional(),
	dither: z.number().min(0).max(1).optional(),
	effort: z.number().int().min(1).max(10).optional(),
	palette: z.boolean().optional(),
	progressive: z.boolean().optional(),
	quality: z.number().int().min(0).max(100).optional(),
});

const sizeSchema = z.strictObject({
	height: z.number().int().positive(),
	scale: z.number().positive().optional(),
	width: z.number().int().positive(),
});

const fields = {
	data: z.unknown().optional(),
	file: z.string().min(1),
	png: pngOptionsSchema.optional(),
	settleMs: z.number().int().min(0).optional(),
	size: sizeSchema.optional(),
	theme: z.enum(["dark", "light"]).optional(),
};

const layoutModule = z.strictObject({ module: z.string().min(1) });
const builtIn = z.enum(BUILT_IN_LAYOUTS);

/** A card of `targets.cards` in `brand.targets.json`: the layout is a built-in name or `{ module }`. */
export const cardEntry = z.strictObject({ ...fields, layout: z.union([builtIn, layoutModule]) });

/** A card handed to `renderCards`: like {@link cardEntry}, and the layout may be a function. */
export const runtimeCard = z.strictObject({
	...fields,
	layout: z.union([
		builtIn,
		layoutModule,
		z.custom<Layout>((value) => typeof value === "function", { error: "A layout function." }),
	]),
});

/** The `file`s that appear more than once, in the order of their second appearance. */
export const duplicateFiles = (cards: readonly { readonly file: string }[]): readonly string[] => {
	const seen = new Set<string>();
	const repeated = new Set<string>();
	for (const { file } of cards) {
		(seen.has(file) ? repeated : seen).add(file);
	}
	return [...repeated];
};
