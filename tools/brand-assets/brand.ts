/**
 * `brand-assets brand` (also `pnpm brand` in this repo): draws every brand file from docs/brand/mark.svg. It writes
 * docs/brand/logo.svg and lockup.svg, then finds each `brand.targets.json` in the repo and runs the targets it lists
 * (favicons, cards, shareCard, react, storybook, apiDocs, flutterIcons, flutterMark, composeMark).
 *
 * Usage: brand-assets brand [--check] [--skip-flutter] [--root=<path>]
 *   --check         write nothing; fail if a generated text file differs from the file on disk (images are not compared)
 *   --skip-flutter  leave the Flutter icons and splash alone (they also need the Flutter SDK, so they are skipped without it)
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { findConsumers } from "./lib/brand/config.ts";
import type { FlutterIconsOptions } from "./lib/brand/flutter-icons.ts";
import { generateFlutterIcons } from "./lib/brand/flutter-icons-render.ts";
import { stampGenerated } from "./lib/brand/generated.ts";
import { BRAND_DIR, readIdentity, tokenPaths } from "./lib/brand/identity.ts";
import { buildLockup, lockupSvg, wordmarkSvg } from "./lib/brand/lockup.ts";
import { logoSvg } from "./lib/brand/mark.ts";
import {
	apiDocs as buildApiDocs,
	banner as buildBanner,
	cards as buildCards,
	composeMark as buildComposeMark,
	favicons as buildFavicons,
	flutterMark as buildFlutterMark,
	react as buildReact,
	shareCard as buildShareCard,
	storybook as buildStorybook,
} from "./lib/brand/targets.ts";
import type { Output } from "./lib/brand/types.ts";
import { resolveRepoRoot } from "./lib/context.ts";
import { readBrand } from "./lib/kit/brand.ts";

const { values } = parseArgs({
	options: {
		check: { type: "boolean" },
		help: { short: "h", type: "boolean" },
		root: { type: "string" },
		"skip-flutter": { type: "boolean" },
	},
});
if (values.help) {
	console.log(
		[
			"Draw every brand file from docs/brand/mark.svg and run each brand.targets.json in the repo.",
			"",
			"Usage: brand-assets brand [--check] [--skip-flutter] [--root=<path>]",
			"",
			"Options:",
			"  --check                write nothing; fail if a generated text file differs from the file on disk",
			"  --skip-flutter         leave the Flutter icons and splash alone",
			"  --root=<path>          project folder (default: BRAND_ASSETS_ROOT, else the folder with docs/brand/brand.identity.json above the cwd)",
			"  --help, -h             show this help message",
		].join("\n")
	);
	process.exit(0);
}
const REPO_ROOT = resolveRepoRoot(values.root);
const check = values.check === true;
const identity = readIdentity(REPO_ROOT);
const lockup = buildLockup(identity);
const tokens = tokenPaths(REPO_ROOT);
const brand = readBrand({
	fontsDir: tokens.fonts,
	identityFile: path.join(REPO_ROOT, BRAND_DIR, "brand.identity.json"),
	tokensFile: tokens.file,
});
const flutterApps: { dir: string; options: FlutterIconsOptions }[] = [];
const jobs = findConsumers(REPO_ROOT).flatMap(({ config, dir }) => {
	const ctx = { brand, dir, identity, lockup, repoRoot: REPO_ROOT };
	const { apiDocs, banner, cards, composeMark, favicons, flutterIcons, flutterMark, react, shareCard, storybook } = config.targets;
	if (flutterIcons) {
		flutterApps.push({ dir, options: flutterIcons });
	}
	return [
		apiDocs && buildApiDocs(ctx, apiDocs),
		banner && buildBanner(ctx, banner),
		cards && buildCards(ctx, cards),
		composeMark && buildComposeMark(ctx, composeMark),
		favicons && buildFavicons(ctx, favicons),
		flutterMark && buildFlutterMark(ctx, flutterMark),
		react && buildReact(ctx, react),
		shareCard && buildShareCard(ctx, shareCard),
		storybook && buildStorybook(ctx, storybook),
	].filter((job): job is NonNullable<typeof job> => Boolean(job));
});
const unstamped: Output[] = [
	{ data: logoSvg(identity.mark, identity.light), file: path.join(REPO_ROOT, BRAND_DIR, "logo.svg") },
	{ data: lockupSvg(identity, lockup), file: path.join(REPO_ROOT, BRAND_DIR, "lockup.svg") },
	{ data: wordmarkSvg(identity, lockup), file: path.join(REPO_ROOT, BRAND_DIR, "wordmark.svg") },
	...(await Promise.all(jobs)).flat(),
];
const outputs: Output[] = unstamped.map(({ data, file }) => ({ data: stampGenerated(file, data), file }));

const rel = (file: string): string => path.relative(REPO_ROOT, file);
const isText = (data: Buffer | string): data is string => typeof data === "string";

if (check) {
	const stale = outputs.filter(
		({ data, file }) => isText(data) && (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== data)
	);
	for (const { file } of stale) {
		console.error(`out of date: ${rel(file)}`);
	}
	if (stale.length > 0) {
		console.error("Run `brand-assets brand` and review the changes.");
		process.exit(1);
	}
	console.log(`brand: ${outputs.length} files checked, the text files match mark.svg`);
	process.exit(0);
}

for (const { data, file } of outputs) {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, data);
	console.log(`wrote ${rel(file)}`);
}

const flutterAvailable = spawnSync("flutter", ["--version"], { stdio: "ignore" }).status === 0;
for (const { dir, options } of values["skip-flutter"] ? [] : flutterApps) {
	// biome-ignore lint/performance/noAwaitInLoops: each app runs the Dart generators in its own folder, one app at a time
	await generateFlutterIcons({
		appDir: dir,
		dark: identity.dark,
		light: identity.light,
		mark: identity.mark,
		options,
		repoRoot: REPO_ROOT,
		skipDart: !flutterAvailable,
	});
}
