/**
 * Draws the PNGs behind `flutter_launcher_icons.yaml` and `flutter_native_splash.yaml` from docs/brand/mark.svg, writes the two
 * YAML files, then runs the two Dart generators. Sizes follow the flutter_native_splash and platform specs:
 *   - the icon and splash images are 1152x1152 with the mark in the central 768 px
 *   - the Android 12 splash is clipped to a 768 px circle, so its mark shrinks until its farthest opaque pixel is inside it
 *   - iOS splash images carry the mark at 960 px (iOS does not crop)
 *   - desktop (`desktopTile`): web, Windows and macOS draw the icon as given, so `desktop.png` is a rounded square in the light
 *     background with the light mark in it
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { FlutterIconsOptions } from "./flutter-icons.ts";
import { launcherIconsYaml, nativeSplashYaml, usesDesktopTile } from "./flutter-icons.ts";
import type { IdentityColors } from "./identity.ts";
import { markViewBox, recolor } from "./mark.ts";

const CANVAS = 1152;
const ICON_MARK = 768;
const IOS_SPLASH_MARK = 960;
const ANDROID12_RADIUS = 384 - 8;
const BRANDING = { boxHeight: 160, boxWidth: 640, height: 320, width: 800 };
const RASTER = 2048;
const BOX_SEPARATOR = /[\s,]+/u;
const SVG_OPEN = /<svg\b[^>]*>/iu;
const SVG_SIZE_ATTRS = /\s(?:width|height)\s*=\s*"[^"]*"/giu;
const SVG_TAG_START = /^<svg/iu;
const OPAQUE = 8;
const TRANSPARENT = { alpha: 0, b: 0, g: 0, r: 0 };
/** desktop.png: a 1024 px canvas, the tile inset like a macOS icon, the standard corner radius, the mark about two thirds of the tile. */
const DESKTOP = { canvas: 1024, markScale: 0.664, radiusRatio: 0.224, tile: 824 };

type Variant = "dark" | "light" | "tinted";

export type FlutterIconsJob = {
	/** The app's folder: the options' paths and the two YAML files are relative to it. */
	readonly appDir: string;
	readonly dark: IdentityColors;
	readonly light: IdentityColors;
	readonly mark: string;
	readonly options: FlutterIconsOptions;
	readonly repoRoot: string;
	/** Skip `dart run flutter_launcher_icons` and `flutter_native_splash:create` (no Flutter SDK). */
	readonly skipDart?: boolean;
};

/** The mark painted for one variant: its tone's colours, or the single tinted colour for every role. */
const paint = (svg: string, variant: Variant, job: FlutterIconsJob): string => {
	if (variant === "tinted") {
		const colour = job.options.tinted;
		return recolor(svg, { accent: colour, ink: colour, secondary: colour, tertiary: colour });
	}
	return recolor(svg, job[variant]);
};

/** Rasterizes the SVG large, trims its transparent margin, and fits it inside a box. */
const renderMark = async (svg: string, boxWidth: number, boxHeight: number): Promise<Buffer> => {
	const [vw = 96, vh = 96] = markViewBox(svg).trim().split(BOX_SEPARATOR).map(Number).slice(2);
	const scale = RASTER / Math.max(vw, vh);
	const sized = svg.replace(SVG_OPEN, (tag) =>
		tag
			.replaceAll(SVG_SIZE_ATTRS, "")
			.replace(SVG_TAG_START, `<svg width="${Math.round(vw * scale)}" height="${Math.round(vh * scale)}"`)
	);
	const trimmed = await sharp(Buffer.from(sized)).png().trim().toBuffer();
	return sharp(trimmed).resize(boxWidth, boxHeight, { background: TRANSPARENT, fit: "contain" }).png().toBuffer();
};

const onCanvas = async (mark: Buffer, width: number, height: number): Promise<Buffer> => {
	const meta = await sharp(mark).metadata();
	const left = Math.floor((width - meta.width) / 2);
	const top = Math.floor((height - meta.height) / 2);
	return sharp(mark)
		.extend({ background: TRANSPARENT, bottom: height - meta.height - top, left, right: width - meta.width - left, top })
		.png()
		.toBuffer();
};

/** The farthest opaque pixel from the canvas centre, in px. */
const maxRadius = async (png: Buffer): Promise<number> => {
	const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const cx = info.width / 2;
	const cy = info.height / 2;
	let max = 0;
	for (let y = 0; y < info.height; y += 1) {
		for (let x = 0; x < info.width; x += 1) {
			if ((data[(y * info.width + x) * 4 + 3] ?? 0) > OPAQUE) {
				max = Math.max(max, Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
			}
		}
	}
	return max;
};

/** The desktop icon: the light mark on a rounded tile in the light background, transparent around the tile. */
const desktopTile = async (svg: string, job: FlutterIconsJob): Promise<Buffer> => {
	const { canvas, markScale, radiusRatio, tile } = DESKTOP;
	const edge = (canvas - tile) / 2;
	const base = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}"><rect x="${edge}" y="${edge}" width="${tile}" height="${tile}" rx="${Math.round(tile * radiusRatio)}" fill="${job.light.background}"/></svg>`
	);
	const size = Math.round(tile * markScale);
	const mark = await renderMark(paint(svg, "light", job), size, size);
	return sharp(base)
		.composite([{ input: await onCanvas(mark, canvas, canvas) }])
		.png()
		.toBuffer();
};

const dart = (cwd: string, args: readonly string[]): void => {
	console.log(`$ dart ${args.join(" ")}`);
	if (spawnSync("dart", [...args], { cwd, stdio: "inherit" }).status !== 0) {
		throw new Error(`dart ${args.join(" ")} failed in ${cwd}.`);
	}
};

/** flutter_native_splash re-formats web/index.html; put the file back when that was all it changed. */
const revertWhitespaceOnly = (cwd: string, file: string): void => {
	const git = (...args: string[]) => spawnSync("git", args, { cwd });
	if (git("rev-parse", "--is-inside-work-tree").status !== 0) {
		return;
	}
	const changed = git("diff", "--quiet", "--", file).status === 1;
	const real = git("diff", "--quiet", "--ignore-all-space", "--ignore-blank-lines", "--", file).status === 1;
	if (changed && !real) {
		git("checkout", "--", file);
		console.log(`reverted whitespace-only changes in ${file}`);
	}
};

/** Writes the icon and splash PNGs and both YAML files, then runs the Dart generators unless `skipDart`. */
export const generateFlutterIcons = async (job: FlutterIconsJob): Promise<void> => {
	const { appDir, options } = job;
	const outDir = path.join(appDir, options.dir);
	const rel = (file: string): string => path.relative(job.repoRoot, file);
	const write = async (file: string, data: Buffer | string, dir = outDir): Promise<void> => {
		fs.mkdirSync(dir, { recursive: true });
		await fs.promises.writeFile(path.join(dir, file), data);
		console.log(`wrote ${rel(path.join(dir, file))}`);
	};

	for (const variant of ["light", "dark", "tinted"] as const) {
		const svg = paint(job.mark, variant, job);
		// biome-ignore lint/performance/noAwaitInLoops: three large rasters, one after another, so the log reads in order
		const icon = await onCanvas(await renderMark(svg, ICON_MARK, ICON_MARK), CANVAS, CANVAS);
		await write(`${variant}.png`, icon);
		if (variant === "tinted") {
			continue;
		}
		await write(
			`ios_splash_${variant}.png`,
			await onCanvas(await renderMark(svg, IOS_SPLASH_MARK, IOS_SPLASH_MARK), CANVAS, CANVAS)
		);
		const radius = await maxRadius(icon);
		const fit = radius > ANDROID12_RADIUS ? Math.floor((ICON_MARK * ANDROID12_RADIUS) / radius) : ICON_MARK;
		await write(`android12_${variant}.png`, await onCanvas(await renderMark(svg, fit, fit), CANVAS, CANVAS));
		if (variant === "light" && fit < ICON_MARK) {
			console.log(`  Android 12 mark shrunk to ${fit}px to fit the circular crop`);
		}
	}

	if (usesDesktopTile(options)) {
		await write("desktop.png", await desktopTile(job.mark, job));
	}
	if (options.wordmark && !options.brandingImages) {
		const wordmark = fs.readFileSync(path.join(appDir, options.wordmark), "utf8");
		for (const variant of ["light", "dark"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: two small images, one after another
			const mark = await renderMark(paint(wordmark, variant, job), BRANDING.boxWidth, BRANDING.boxHeight);
			await write(`branding_${variant}.png`, await onCanvas(mark, BRANDING.width, BRANDING.height));
		}
	}

	const input = { dark: job.dark, light: job.light, options };
	await write("flutter_launcher_icons.yaml", launcherIconsYaml(input), appDir);
	await write("flutter_native_splash.yaml", nativeSplashYaml(input), appDir);
	if (job.skipDart) {
		return;
	}
	dart(appDir, ["run", "flutter_launcher_icons"]);
	dart(appDir, ["run", "flutter_native_splash:create"]);
	if (options.platforms.web) {
		revertWhitespaceOnly(appDir, "web/index.html");
	}
};
