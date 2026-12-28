/**
 * The website's images, written into the web app's public folder (`website.publicDir`, relative to the app):
 *
 * - favicon.svg, favicon.ico, apple-touch-icon.png  the logo mark on the dark ground (see lib/favicons.ts)
 * - og-default.png        1200x630 share card: lockup, `website.shareCard.title` and two phones
 * - shots/<device>-<screen>-<light|dark>.webp  each `website.shots` capture resized for the page's device frames. A Mac
 *   capture's own title bar is replaced with one in the surface colour.
 *
 * Needs the brand mark (docs/brand/mark.svg), the dark icon and the captures. Run `capture` first.
 *
 * Usage: pnpm nx run brand-assets:website [-- --app=<name>]
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { writeFavicons } from "./lib/brand/favicons.ts";
import { BRAND_DIR, tokenPaths } from "./lib/brand/identity.ts";
import { captureFile, requireCaptures } from "./lib/captures.ts";
import { parseCli } from "./lib/cli.ts";
import type { Device, Tone } from "./lib/config.ts";
import { createContext } from "./lib/context.ts";
import { readBrand } from "./lib/kit/brand.ts";
import { renderCardFiles } from "./lib/kit/cards.ts";

const { app, root } = parseCli({
	description: "Write the website's favicons, touch icon, share card and screenshots into its public folder.",
	usage: "brand-assets website [--app=<name>]",
});
const ctx = createContext(app, root);
const { palette } = ctx.brand;

const OG = { height: 630, scale: 2, width: 1200 };
const WEBP_QUALITY = 82;
/** The title bar drawn above a Mac capture, at 2x. */
const MAC_BAR_PX = 56;

const svg = ctx.identity.mark;
const publicDir = path.resolve(ctx.appRoot, ctx.config.website.publicDir);
const shotsDir = path.join(publicDir, "shots");
fs.mkdirSync(shotsDir, { recursive: true });

/** A Mac capture under a plain title bar in the app's surface colour, flattened to one image. The capture is the window's
 * content only (the app draws no title bar of its own), so all of it is kept. */
const macFramed = async (source: string, tone: Tone): Promise<Buffer> => {
	const { height = 0, width = 0 } = await sharp(source).metadata();
	const bar = palette[tone].surface;
	const dot = (cx: number, fill: string): string => `<circle cx="${cx}" cy="${MAC_BAR_PX / 2}" r="11" fill="${fill}"/>`;
	const barSvg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${MAC_BAR_PX}"><rect width="${width}" height="${MAC_BAR_PX}" fill="${bar}"/>${dot(36, "#FF5F57")}${dot(70, "#FEBC2E")}${dot(104, "#28C840")}</svg>`
	);
	// Flattened to a buffer first: sharp would otherwise resize before compositing, and the pieces would no longer fit.
	return await sharp({ create: { background: bar, channels: 3, height: height + MAC_BAR_PX, width } })
		.composite([
			{ input: barSvg, left: 0, top: 0 },
			{ input: source, left: 0, top: MAC_BAR_PX },
		])
		.png()
		.toBuffer();
};

const writeShot = async (device: Device, capture: string, tone: Tone, width: number): Promise<void> => {
	const source = captureFile(ctx, device, capture, tone);
	const input = device === "macos" ? sharp(await macFramed(source, tone)) : sharp(source);
	const target = path.join(shotsDir, `${device}-${capture}-${tone}.webp`);
	// withoutEnlargement keeps a small capture at its own size instead of blurring it up.
	await input.resize({ width, withoutEnlargement: true }).webp({ quality: WEBP_QUALITY }).toFile(target);
	console.log(`wrote ${path.relative(ctx.repoRoot, target)}`);
};

const writeShots = async (): Promise<void> => {
	const jobs = ctx.config.website.shots.flatMap((shot) => {
		requireCaptures(ctx, shot.device, [shot.screen]);
		return (["light", "dark"] as const).map((tone) => writeShot(shot.device, shot.screen, tone, shot.width));
	});
	await Promise.all(jobs);
};

/** The og-default.png card: the `phones` layout with the app's captures, drawn through the kit like any other card. */
const writeShareCard = async (): Promise<void> => {
	if (!ctx.config.featureGraphic) {
		console.log("no featureGraphic in the config: skipped the share card (og-default.png)");
		return;
	}
	const { screens: featureScreens, title } = ctx.config.featureGraphic;
	requireCaptures(ctx, "iphone", featureScreens);
	const [first, second = first] = featureScreens;
	if (!(first && second)) {
		throw new Error("featureGraphic.screens needs at least one screen for the share card.");
	}
	const tokenFiles = tokenPaths(ctx.repoRoot);
	const { colors } = ctx.config.brand;
	const [file] = await renderCardFiles({
		// The app's tokens file and its colour and font choices apply, as they do for every other image of the app.
		brand: readBrand({
			fontsDir: tokenFiles.fonts,
			identityFile: path.join(ctx.repoRoot, BRAND_DIR, "brand.identity.json"),
			tokensFile: ctx.config.brand.tokens ? path.join(ctx.repoRoot, ctx.config.brand.tokens) : tokenFiles.file,
		}),
		cards: [
			{
				data: {
					back: captureFile(ctx, "iphone", second, "dark"),
					colors: { accent: colors.accent, background: colors.background, surface: colors.surface, text: colors.text },
					font: ctx.config.brand.font,
					front: captureFile(ctx, "iphone", first, "light"),
					logo: ctx.appFile(ctx.config.app.icon.dark),
					name: ctx.brandName,
					title: ctx.config.website.shareCard?.title ?? title,
				},
				file: path.join(publicDir, "og-default.png"),
				layout: "phones",
				size: OG,
				theme: "dark",
			},
		],
		dir: ctx.appRoot,
	});
	if (file) {
		console.log(`wrote ${path.relative(ctx.repoRoot, file)} (${(fs.statSync(file).size / 1024).toFixed(1)} KB)`);
	}
};

await writeShots();
await writeFavicons({
	// The same colours and title as the `favicons` target of `brand-assets brand`, so the two never disagree on these files.
	colors: ctx.identity.dark,
	mark: svg,
	outDir: publicDir,
	title: ctx.identity.name,
});
await writeShareCard();
