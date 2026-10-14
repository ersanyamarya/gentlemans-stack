/**
 * The store listing icons: the App Store icon (1024x1024, no alpha, Apple rejects one with alpha) and the Play icon
 * (512x512, with alpha). Both are the app's light icon composited onto the light background token, so they match the
 * installed icon.
 *
 * Writes dist/<project>/store/store-icons/. The icon source is app-relative `app.icon.light` (see image-gen.config.json).
 *
 * Usage: pnpm nx run image-gen-tools:store-icons
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { isHelpRequested, printHelp } from "./lib/cli.ts";
import { appFile, config, DIST, palette } from "./lib/config.ts";

const HELP = {
	description: "Render the App Store (1024, no alpha) and Play (512, alpha) listing icons.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "pnpm nx run image-gen-tools:store-icons",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const source = appFile(config.app.icon.light);
if (!fs.existsSync(source)) {
	throw new Error(
		`Missing apps/${config.project}/${config.app.icon.light}: run the flutter-brand-icons skill (or your icon tool) first.`
	);
}

const outDir = path.join(DIST, "store", "store-icons");
fs.mkdirSync(outDir, { recursive: true });

const ICONS = [
	{ alpha: false, file: "app-store-icon-1024.png", size: 1024 },
	{ alpha: true, file: "play-store-icon-512.png", size: 512 },
] as const;

await Promise.all(
	ICONS.map(async (icon) => {
		// flatten() bakes the transparent margin onto the background and drops alpha. ensureAlpha() puts back a fully
		// opaque channel only where the spec asks for alpha.
		let pipeline = sharp(source).resize(icon.size, icon.size).flatten({ background: palette.light.background });
		if (icon.alpha) {
			pipeline = pipeline.ensureAlpha();
		}
		const target = path.join(outDir, icon.file);
		await pipeline.png().toFile(target);
		console.log(`wrote ${path.relative(DIST, target)} (${icon.size}x${icon.size}, alpha: ${icon.alpha})`);
	})
);
