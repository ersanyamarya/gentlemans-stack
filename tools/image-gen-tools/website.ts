/**
 * The website's images, written into the web app's public folder (website.publicDir in image-gen.config.json):
 *
 * - favicon.svg           the logo mark in the text colour, light on dark in dark mode
 * - favicon.ico           16, 32 and 48 px frames
 * - apple-touch-icon.png  180 px, on the light background (iOS paints no transparency)
 * - og-default.png        1200x630 share card: lockup, headline and one phone
 * - shots/<screen>-<light|dark>.webp  the captures resized for the page's device frames
 *
 * Needs the logo SVG (app.icon.logo) and the captures. Run `capture` first.
 *
 * Usage: pnpm nx run image-gen-tools:website
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { captureFile, dataUri, requireCaptures } from "./lib/captures.ts";
import { isHelpRequested, printHelp } from "./lib/cli.ts";
import { appFile, config, palette, REPO_ROOT } from "./lib/config.ts";
import { deviceFrame, PHONE_ASPECT } from "./lib/device-frame.ts";
import { withRenderer } from "./lib/render.ts";
import { escapeHtml, titleHtml } from "./lib/store-design.ts";

const SVG_WIDTH = /(<svg[^>]*?)\swidth="[^"]*"/;
const SVG_HEIGHT = /(<svg[^>]*?)\sheight="[^"]*"/;
const SVG_OPEN = /(<svg[^>]*>)/;

const HELP = {
	description: "Write the website's favicons, touch icon, share card and screenshots into its public folder.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "pnpm nx run image-gen-tools:website",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const OG = { height: 630, scale: 2, width: 1200 };
const ICO_SIZES = [16, 32, 48] as const;
const APPLE_SIZE = 180;
/** Share of the icon square the mark fills. */
const MARK_SHARE = 0.62;
const WEBP_QUALITY = 82;

const logoPath = appFile(config.app.icon.logo);
if (!fs.existsSync(logoPath)) {
	throw new Error(`Missing ${path.relative(REPO_ROOT, logoPath)}: the logo SVG is the source of every website icon.`);
}
const svg = fs.readFileSync(logoPath, "utf8");
const publicDir = path.join(REPO_ROOT, config.website.publicDir);
const shotsDir = path.join(publicDir, "shots");
fs.mkdirSync(shotsDir, { recursive: true });

/** The logo with its black fill swapped and its size pinned, so it rasterises at `size` instead of upscaling. */
const coloredLogo = (color: string, size: number): string =>
	svg
		.replace(/fill="black"/g, `fill="${color}"`)
		.replace(SVG_WIDTH, `$1 width="${size}"`)
		.replace(SVG_HEIGHT, `$1 height="${size}"`);

const faviconSvg = (): string => {
	const style = `<style>.m{fill:${palette.light.text}}@media (prefers-color-scheme:dark){.m{fill:${palette.dark.text}}}</style>`;
	return svg
		.replace(/fill="black"/g, 'class="m"')
		.replace(/\s(width|height)="[^"]*"/g, "")
		.replace(SVG_OPEN, `$1<title>${escapeHtml(config.app.brandName)}</title>${style}`);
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

const writeShots = async (): Promise<void> => {
	const jobs = config.website.shots.flatMap((shot) => {
		requireCaptures([shot.capture]);
		return (["light", "dark"] as const).map(async (tone) => {
			const target = path.join(shotsDir, `${shot.capture}-${tone}.webp`);
			await sharp(captureFile(shot.capture, tone))
				.resize({ width: shot.width, withoutEnlargement: true })
				.webp({ quality: WEBP_QUALITY })
				.toFile(target);
			console.log(`wrote ${path.relative(REPO_ROOT, target)}`);
		});
	});
	await Promise.all(jobs);
};

const shareCardPng = async (): Promise<Buffer> => {
	const hero = config.website.shots[0]?.capture ?? config.cards[0]?.capture;
	if (!hero) {
		throw new Error("image-gen.config.json needs a website shot or a card for the share card.");
	}
	requireCaptures([hero]);
	const colors = palette.dark;
	const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${config.brand.fontsHref}">
<style>*{margin:0;padding:0;box-sizing:border-box}
body{width:${OG.width}px;height:${OG.height}px;overflow:hidden;font-family:${config.brand.fontFamily};color:${colors.text};background:${colors.background}}</style></head><body>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,${colors.background},${colors.surface})"></div>
<div style="position:absolute;left:72px;top:50%;transform:translateY(-50%);width:470px">
	<div style="display:flex;align-items:center;gap:16px">
		<img src="${dataUri(appFile(config.app.icon.dark))}" alt="" style="width:48px;height:48px" />
		<span style="font-size:30px;font-weight:800;letter-spacing:0.14em">${escapeHtml(config.app.brandName.toUpperCase())}</span>
	</div>
	<h1 style="margin-top:28px;font-size:50px;line-height:1.06;font-weight:800;letter-spacing:-0.025em">${titleHtml(config.featureGraphic.title, "dark")}</h1>
</div>
<div style="position:absolute;left:600px;top:150px;width:760px;border-radius:18px;overflow:hidden;background:${palette.light.surface};box-shadow:0 40px 90px -30px rgba(0,0,0,0.6)">
	<img src="${dataUri(captureFile(hero, "light"))}" alt="" style="display:block;width:100%;height:auto" />
</div>
${deviceFrame(dataUri(captureFile(hero, "dark")), { aspect: PHONE_ASPECT, camera: "island", left: 548, tiltDeg: -6, top: 262, width: 196, zIndex: 3 })}
</body></html>`;
	return await withRenderer({ height: OG.height, scale: OG.scale, width: OG.width }, (render) => render(html));
};

await writeShots();
writePublic("favicon.svg", faviconSvg());
writePublic("favicon.ico", buildIco(await Promise.all(ICO_SIZES.map(async (size) => ({ data: await iconPng(size), size })))));
writePublic("apple-touch-icon.png", await iconPng(APPLE_SIZE));
const share = await shareCardPng();
writePublic(
	"og-default.png",
	await sharp(share)
		.resize(OG.width, OG.height, { kernel: "lanczos3" })
		.flatten({ background: palette.dark.background })
		.png()
		.toBuffer()
);
