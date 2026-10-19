/**
 * The website's images, written into the web app's public folder (`website.publicDir`, relative to the app):
 *
 * - favicon.svg           the logo mark in the text colour, the dark text colour in dark mode
 * - favicon.ico           16, 32 and 48 px frames
 * - apple-touch-icon.png  180 px, on the light background (iOS paints no transparency)
 * - og-default.png        1200x630 share card: lockup, `website.shareCard.title` and two phones
 * - shots/<device>-<screen>-<light|dark>.webp  each `website.shots` capture resized for the page's device frames. A Mac
 *   capture's own title bar is replaced with one in the surface colour.
 *
 * Needs the logo SVG (`app.icon.logo`), the dark icon and the captures. Run `capture` first.
 *
 * Usage: pnpm nx run image-gen-tools:website [-- --app=<name>]
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { bannerDocument } from "./lib/banner.ts";
import { captureFile, dataUri, requireCaptures } from "./lib/captures.ts";
import { parseCli } from "./lib/cli.ts";
import type { Device, Tone } from "./lib/config.ts";
import { createContext, REPO_ROOT } from "./lib/context.ts";
import { withRenderer } from "./lib/render.ts";
import { escapeHtml } from "./lib/store-design.ts";

const SVG_OPEN = /(<svg[^>]*>)/;
const SVG_SIZE_ATTRS = /\s(width|height)="[^"]*"/g;
const SVG_BLACK_FILL = /fill="(?:black|#000(?:000)?)"/g;

const { app } = parseCli({
	description: "Write the website's favicons, touch icon, share card and screenshots into its public folder.",
	usage: "pnpm nx run image-gen-tools:website [-- --app=<name>]",
});
const ctx = createContext(app);
const { palette } = ctx.brand;

const OG = { height: 630, scale: 2, width: 1200 };
const ICO_SIZES = [16, 32, 48] as const;
const APPLE_SIZE = 180;
/** Share of the icon square the mark fills. */
const MARK_SHARE = 0.62;
const WEBP_QUALITY = 82;
/** A Mac capture's own title bar, at 2x, and the replacement bar we draw. */
const MAC_TITLE_PX = 64;
const MAC_BAR_PX = 56;

const logoPath = ctx.appFile(ctx.config.app.icon.logo);
if (!fs.existsSync(logoPath)) {
	throw new Error(`Missing ${path.relative(REPO_ROOT, logoPath)}: the logo SVG is the source of every website icon.`);
}
const svg = fs.readFileSync(logoPath, "utf8");
const publicDir = path.resolve(ctx.appRoot, ctx.config.website.publicDir);
const shotsDir = path.join(publicDir, "shots");
fs.mkdirSync(shotsDir, { recursive: true });

/** The logo with its black fill swapped and its size pinned, so it rasterises at `size` instead of upscaling. */
const coloredLogo = (color: string, size: number): string =>
	svg
		.replace(SVG_BLACK_FILL, `fill="${color}"`)
		.replace(SVG_SIZE_ATTRS, "")
		.replace("<svg", `<svg width="${size}" height="${size}"`);

const faviconSvg = (): string => {
	const style = `<style>.m{fill:${palette.light.text}}@media (prefers-color-scheme:dark){.m{fill:${palette.dark.text}}}</style>`;
	return svg
		.replace(SVG_BLACK_FILL, 'class="m"')
		.replace(SVG_SIZE_ATTRS, "")
		.replace(SVG_OPEN, `$1<title>${escapeHtml(ctx.config.app.brandName)}</title>${style}`);
};

/** A square PNG icon: the mark centred on the light background. */
const iconPng = async (size: number): Promise<Buffer> => {
	const mark = Math.round(size * MARK_SHARE);
	const pad = Math.round((size - mark) / 2);
	const markPng = await sharp(Buffer.from(coloredLogo(palette.light.text, mark)))
		.png()
		.toBuffer();
	return await sharp({ create: { background: palette.light.background, channels: 4, height: size, width: size } })
		.composite([{ input: markPng, left: pad, top: pad }])
		.png()
		.toBuffer();
};

/** An ICO file holding PNG frames, which every current browser reads. */
const buildIco = (frames: readonly { data: Buffer; size: number }[]): Buffer => {
	const header = Buffer.alloc(6);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(frames.length, 4);
	let offset = 6 + frames.length * 16;
	const entries = frames.map(({ data, size }) => {
		const entry = Buffer.alloc(16);
		entry.writeUInt8(size, 0);
		entry.writeUInt8(size, 1);
		entry.writeUInt16LE(1, 4);
		entry.writeUInt16LE(32, 6);
		entry.writeUInt32LE(data.length, 8);
		entry.writeUInt32LE(offset, 12);
		offset += data.length;
		return entry;
	});
	return Buffer.concat([header, ...entries, ...frames.map((frame) => frame.data)]);
};

const writePublic = (name: string, data: Buffer | string): void => {
	const target = path.join(publicDir, name);
	fs.writeFileSync(target, data);
	console.log(`wrote ${path.relative(REPO_ROOT, target)} (${(fs.statSync(target).size / 1024).toFixed(1)} KB)`);
};

/** A Mac capture with its own title bar swapped for a plain one in the app's surface colour, flattened to one image. */
const macFramed = async (source: string, tone: Tone): Promise<Buffer> => {
	const { height = 0, width = 0 } = await sharp(source).metadata();
	const bar = palette[tone].surface;
	const dot = (cx: number, fill: string): string => `<circle cx="${cx}" cy="${MAC_BAR_PX / 2}" r="11" fill="${fill}"/>`;
	const barSvg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${MAC_BAR_PX}"><rect width="${width}" height="${MAC_BAR_PX}" fill="${bar}"/>${dot(36, "#FF5F57")}${dot(70, "#FEBC2E")}${dot(104, "#28C840")}</svg>`
	);
	const body = await sharp(source)
		.extract({ height: height - MAC_TITLE_PX, left: 0, top: MAC_TITLE_PX, width })
		.toBuffer();
	// Flattened to a buffer first: sharp would otherwise resize before compositing, and the pieces would no longer fit.
	return await sharp({ create: { background: bar, channels: 3, height: height - MAC_TITLE_PX + MAC_BAR_PX, width } })
		.composite([
			{ input: barSvg, left: 0, top: 0 },
			{ input: body, left: 0, top: MAC_BAR_PX },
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
	console.log(`wrote ${path.relative(REPO_ROOT, target)}`);
};

const writeShots = async (): Promise<void> => {
	const jobs = ctx.config.website.shots.flatMap((shot) => {
		requireCaptures(ctx, shot.device, [shot.capture]);
		return (["light", "dark"] as const).map((tone) => writeShot(shot.device, shot.capture, tone, shot.width));
	});
	await Promise.all(jobs);
};

const shareCardPng = async (): Promise<Buffer> => {
	const { captures, title } = ctx.config.featureGraphic;
	requireCaptures(ctx, "iphone", captures);
	const [first, second = first] = captures;
	if (!(first && second)) {
		throw new Error("featureGraphic.captures needs at least one screen for the share card.");
	}
	const html = bannerDocument(ctx, {
		back: dataUri(captureFile(ctx, "iphone", second, "dark")),
		front: dataUri(captureFile(ctx, "iphone", first, "light")),
		height: OG.height,
		logoSrc: dataUri(ctx.appFile(ctx.config.app.icon.dark)),
		title: ctx.config.website.shareCard?.title ?? title,
		width: OG.width,
	});
	return await withRenderer({ height: OG.height, scale: OG.scale, width: OG.width }, (render) => render(html));
};

await writeShots();
writePublic("favicon.svg", faviconSvg());
writePublic("favicon.ico", buildIco(await Promise.all(ICO_SIZES.map(async (size) => ({ data: await iconPng(size), size })))));
writePublic("apple-touch-icon.png", await iconPng(APPLE_SIZE));
writePublic(
	"og-default.png",
	await sharp(await shareCardPng())
		.resize(OG.width, OG.height, { kernel: "lanczos3" })
		.flatten({ background: palette.dark.background })
		.png()
		.toBuffer()
);
