/**
 * The built-in `phones` layout: the lockup and a title on the left, two phone captures on the right (the light-theme screen in
 * front, the dark-theme one behind). It is the layout of the Play feature graphic and the website's share card, drawn in the
 * card's theme. It is laid out for 1024 px wide and scaled by `width / 1024`.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { bannerDocument } from "../banner.ts";
import { dataUri, imageAspect } from "../captures.ts";
import type { Layout } from "../kit.ts";
import type { Look } from "../store-design.ts";
import { colorToken, fontToken, parseData } from "./shared.ts";

/** What a `phones` card's `data` may hold. Paths are relative to the folder of `brand.targets.json` (or absolute). */
export const phonesData = z.strictObject({
	/** The screen on the phone behind, usually the dark-theme capture. A PNG. */
	back: z.string().min(1),
	/**
	 * Colour token names, each defaulting to the brand: `accent` to the accent role, `background` to the background role,
	 * `text` to the ink role, `surface` to the `surface` token (the background when there is none).
	 */
	colors: z
		.strictObject({
			accent: z.string().optional(),
			background: z.string().optional(),
			surface: z.string().optional(),
			text: z.string().optional(),
		})
		.optional(),
	/** The font token the title and name are set in. Default: the brand's font. */
	font: z.string().optional(),
	/** The screen on the phone in front, usually the light-theme capture. A PNG. */
	front: z.string().min(1),
	/** The icon beside the name, on the dark ground. A PNG, SVG or other web image. */
	logo: z.string().min(1),
	/** The name drawn beside the icon, upper-cased. Default: the brand's name. */
	name: z.string().min(1).optional(),
	/** The headline. A line break is `\n` and `*word*` takes the accent colour. */
	title: z.string().min(1),
});
export type PhonesData = z.infer<typeof phonesData>;

const MIME: Readonly<Record<string, string>> = {
	".jpeg": "image/jpeg",
	".jpg": "image/jpeg",
	".png": "image/png",
	".svg": "image/svg+xml",
	".webp": "image/webp",
};

const requireFile = (field: string, file: string): string => {
	if (!fs.existsSync(file)) {
		throw new Error(`data.${field}: ${file} does not exist.`);
	}
	return file;
};

export const phonesLayout: Layout = async ({ brand, data, dir, size }) => {
	const options = parseData("phones", phonesData, data);
	const token = (field: "accent" | "background" | "surface" | "text", fallback: string): string => {
		const name = options.colors?.[field];
		return name ? colorToken(brand, `colors.${field}`, name) : fallback;
	};
	const { accent, background, ink } = brand.roles;
	const text = token("text", ink);
	const colors = {
		accent: token("accent", accent),
		background: token("background", background),
		body: text,
		surface: token("surface", brand.colors.surface ?? background),
		text,
	};
	const family = fontToken(brand, "font", options.font ?? brand.font);
	const look: Look = {
		// The brand's `@font-face` rules are injected by `renderCards`, so the document carries none.
		brand: { fontFaces: "", fontFamily: `"${family}", system-ui, sans-serif`, palette: { dark: colors, light: colors } },
		brandName: options.name ?? brand.name,
	};
	const [front, back, logo] = [
		requireFile("front", path.resolve(dir, options.front)),
		requireFile("back", path.resolve(dir, options.back)),
		requireFile("logo", path.resolve(dir, options.logo)),
	];
	return bannerDocument(look, {
		aspect: await imageAspect(front),
		back: dataUri(back),
		front: dataUri(front),
		height: size.height,
		logoSrc: dataUri(logo, MIME[path.extname(logo).toLowerCase()]),
		title: options.title,
		width: size.width,
	});
};
