/** One function per target of a consumer's brand.targets.json. Each returns the files it wants written. */
import path from "node:path";
import { drawCards } from "../kit/cards.ts";
import type { Card } from "../kit.ts";
import type { BannerOptions } from "./banner.ts";
import { bannerPng } from "./banner.ts";
import type { ComposeMarkOptions } from "./compose-mark.ts";
import { composeMarkKotlin } from "./compose-mark.ts";
import type { CardEntry } from "./config.ts";
import { faviconOutputs } from "./favicons.ts";
import type { FlutterMarkOptions } from "./flutter-mark.ts";
import { flutterMarkDart } from "./flutter-mark.ts";
import { tokenFont } from "./identity.ts";
import { lockupSvg } from "./lockup.ts";
import { logoComponents } from "./react.ts";
import type { ShareCardOptions } from "./share-card.ts";
import type { StorybookOptions } from "./storybook-head.ts";
import { storybookHead } from "./storybook-head.ts";
import type { Output, TargetContext } from "./types.ts";

const dark = (ctx: TargetContext) => ctx.identity.dark;

export const favicons = (ctx: TargetContext, options: { dir: string }): Promise<readonly Output[]> =>
	faviconOutputs({
		colors: dark(ctx),
		mark: ctx.identity.mark,
		outDir: path.join(ctx.dir, options.dir),
		title: ctx.identity.name,
	});

/** Draws cards and returns their PNGs as outputs, so `brand` writes them like every other target. */
const cardOutputs = async (ctx: TargetContext, list: readonly Card[]): Promise<readonly Output[]> =>
	await drawCards({ brand: ctx.brand, cards: list, dir: ctx.dir });

/** The share card is one `text` card at 1200x630 on the dark ground. */
export const shareCard = (ctx: TargetContext, options: ShareCardOptions): Promise<readonly Output[]> =>
	cardOutputs(ctx, [
		{
			data: { address: options.address, eyebrow: options.eyebrow, facts: options.facts, headline: options.headline },
			file: options.file,
			layout: "text",
			size: { height: 630, scale: 2, width: 1200 },
			theme: "dark",
		},
	]);

/** The `cards` target. A layout module must lie inside the project, so a config cannot load code from elsewhere. */
export const cards = (ctx: TargetContext, entries: readonly CardEntry[]): Promise<readonly Output[]> =>
	cardOutputs(
		ctx,
		entries.map((entry) => {
			if (typeof entry.layout === "string") {
				return { ...entry, layout: entry.layout };
			}
			const absolute = path.resolve(ctx.dir, entry.layout.module);
			const relative = path.relative(ctx.repoRoot, absolute);
			if (relative.startsWith("..") || path.isAbsolute(relative)) {
				throw new Error(`Card ${entry.file}: the layout module ${entry.layout.module} is outside the project (${ctx.repoRoot}).`);
			}
			return { ...entry, layout: { module: absolute } };
		})
	);

/** One banner, or several (a TV banner and a store graphic, say), each with its own size and text. */
export const banner = async (ctx: TargetContext, options: BannerOptions | readonly BannerOptions[]): Promise<readonly Output[]> =>
	await Promise.all(
		[options].flat().map(async (one) => ({
			data: await bannerPng({ identity: ctx.identity, lockup: ctx.lockup, options: one, repoRoot: ctx.repoRoot }),
			file: path.join(ctx.dir, one.file),
		}))
	);

export const react = (ctx: TargetContext, options: { file: string }): readonly Output[] => [
	{ data: logoComponents(ctx.lockup), file: path.join(ctx.dir, options.file) },
];

/** A Flutter widget that paints the mark, one `Color` parameter per colour role. */
export const flutterMark = (ctx: TargetContext, options: FlutterMarkOptions): readonly Output[] => [
	{
		data: flutterMarkDart({ label: ctx.identity.name, mark: ctx.identity.mark, name: options.className }),
		file: path.join(ctx.dir, options.file),
	},
];

/** A Compose `ImageVector` of the mark, one `Color` parameter per colour role. */
export const composeMark = (ctx: TargetContext, options: ComposeMarkOptions): readonly Output[] => [
	{
		data: composeMarkKotlin({ mark: ctx.identity.mark, name: options.functionName, package: options.package }),
		file: path.join(ctx.dir, options.file),
	},
];

/** A `data:` URI of the favicon, for HTML a service serves without a static folder (the API reference page). */
export const apiDocs = async (ctx: TargetContext, options: { file: string }): Promise<readonly Output[]> => {
	const [favicon] = await favicons(ctx, { dir: "." });
	const svg = String(favicon?.data ?? "").trim();
	return [
		{
			data: `export const brandFavicon = ${JSON.stringify(`data:image/svg+xml,${encodeURIComponent(svg)}`)};\n`,
			file: path.join(ctx.dir, options.file),
		},
	];
};

/** Storybook's static folder: the lockup for the sidebar, the favicon, the page head (token font CSS served from ui-libs/design-tokens/fonts, title and link-preview tags), and the file that names the fonts. */
export const storybook = async (ctx: TargetContext, options: StorybookOptions): Promise<readonly Output[]> => {
	const root = path.join(ctx.dir, options.dir);
	const statics = path.join(root, "static");
	const [favicon] = await favicons(ctx, { dir: "." });
	const [sans, mono] = [tokenFont(ctx.repoRoot, "sans"), tokenFont(ctx.repoRoot, "mono")];
	const faces = [sans, mono].flatMap(({ family, files }) =>
		files.map(({ file, style, weight }) => ({ family, file: file.replace(".ttf", ".woff2"), style, weight }))
	);
	const brand = { fontBase: `"${sans.family}", sans-serif`, fontCode: `"${mono.family}", monospace`, name: ctx.identity.name };
	return [
		{ data: lockupSvg(ctx.identity, ctx.lockup), file: path.join(statics, "lockup.svg") },
		{ data: favicon?.data ?? "", file: path.join(statics, "favicon.svg") },
		{ data: storybookHead({ faces, name: ctx.identity.name, options }), file: path.join(root, "manager-head.html") },
		{
			data: `export const brand = ${JSON.stringify(brand, null, "\t")} as const;\n`,
			file: path.join(root, "brand.g.ts"),
		},
	];
};
