/**
 * The Play Console feature graphic: a 1024x500 banner (no alpha). The brand lockup and `featureGraphic.title` sit on the
 * left, and the first card's screen in both themes sits on the right. Rendered at 2x and downscaled with Lanczos so the
 * screens stay sharp. Play crops the banner per device, so keep the copy well inside the edges.
 *
 * Writes dist/<project>/store/feature-graphic/play-feature-graphic.png. Run `capture` first.
 *
 * Usage: pnpm nx run image-gen-tools:feature-graphic
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { captureFile, dataUri, requireCaptures } from "./lib/captures.ts";
import { isHelpRequested, printHelp } from "./lib/cli.ts";
import { appFile, config, DIST, palette } from "./lib/config.ts";
import { deviceFrame, PHONE_ASPECT } from "./lib/device-frame.ts";
import { withRenderer } from "./lib/render.ts";
import { escapeHtml, titleHtml } from "./lib/store-design.ts";

const HELP = {
	description: "Render the Play Console feature graphic (1024x500, no alpha).",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "pnpm nx run image-gen-tools:feature-graphic",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

/** Google Play's feature graphic size. */
const WIDTH = 1024;
const HEIGHT = 500;
const SCALE = 2;

const hero = config.cards[0]?.capture;
if (!hero) {
	throw new Error("image-gen.config.json has no cards: the feature graphic reuses the first card's screen.");
}
requireCaptures([hero]);

const colors = palette.dark;
const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${config.brand.fontsHref}">
<style>*{margin:0;padding:0;box-sizing:border-box}
body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;font-family:${config.brand.fontFamily};background:${colors.background}}</style></head><body>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,${colors.background},${colors.surface})"></div>
<div style="position:absolute;left:64px;top:50%;transform:translateY(-50%);width:470px;z-index:5">
	<div style="display:flex;align-items:center;gap:14px">
		<img src="${dataUri(appFile(config.app.icon.dark))}" alt="" style="width:44px;height:44px;border-radius:10px" />
		<span style="font-size:26px;font-weight:800;letter-spacing:0.14em;color:${colors.text}">${escapeHtml(config.app.brandName.toUpperCase())}</span>
	</div>
	<h1 style="margin-top:24px;font-size:42px;line-height:1.06;font-weight:800;letter-spacing:-0.025em;color:${colors.text}">${titleHtml(config.featureGraphic.title, "dark")}</h1>
</div>
${deviceFrame(dataUri(captureFile(hero, "dark")), { aspect: PHONE_ASPECT, camera: "island", left: 785, tiltDeg: 6, top: 110, width: 190, zIndex: 3 })}
${deviceFrame(dataUri(captureFile(hero, "light")), { aspect: PHONE_ASPECT, camera: "island", left: 605, tiltDeg: -6, top: 150, width: 190, zIndex: 4 })}
</body></html>`;

const png = await withRenderer({ height: HEIGHT, scale: SCALE, width: WIDTH }, (render) => render(html));
const outDir = path.join(DIST, "store", "feature-graphic");
fs.mkdirSync(outDir, { recursive: true });
const target = path.join(outDir, "play-feature-graphic.png");
await sharp(png)
	.resize(WIDTH, HEIGHT, { kernel: "lanczos3" })
	.flatten({ background: palette.light.background })
	.png()
	.toFile(target);
console.log(`wrote ${path.relative(DIST, target)} (${WIDTH}x${HEIGHT}, no alpha)`);
