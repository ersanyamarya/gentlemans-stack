/**
 * Store screenshot cards, one per file, for the App Store (ios) and Play (android). Design: lib/store-design.ts.
 *
 * Android shows the iPhone captures: Flutter renders the same UI on both platforms. Cards are flattened to opaque RGB,
 * since the stores reject transparency.
 *
 * Writes dist/<project>/store/store-assets/<target>/NN-<name>.png. Run `capture` first.
 *
 * Usage: pnpm nx run image-gen-tools:store-cards [-- ios|android]
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { captureFile, dataUri, requireCaptures } from "./lib/captures.ts";
import { isHelpRequested, printHelp } from "./lib/cli.ts";
import { appFile, config, DIST, type StoreTarget, type Tone } from "./lib/config.ts";
import { withRenderer } from "./lib/render.ts";
import { CANVAS, cardDocument, type Screens } from "./lib/store-design.ts";

const HELP = {
	description: "Render the App Store and Play store screenshot cards from the captures.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Render one target (ios or android). Default: both.", flag: "[ios|android]" },
	],
	usage: "pnpm nx run image-gen-tools:store-cards [-- ios|android]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const ALL: readonly StoreTarget[] = ["ios", "android"];
const requested = args.find((arg) => !arg.startsWith("-"));
if (requested && !ALL.includes(requested as StoreTarget)) {
	throw new Error(`Unknown target "${requested}". Use ios or android.`);
}
const targets = requested ? [requested as StoreTarget] : ALL;

/** A PNG data URI of the app icon that reads on this ground: the light mark on dark, the dark mark on light. */
const logo = (tone: Tone): string => dataUri(appFile(config.app.icon[tone]));

const renderTarget = async (target: StoreTarget): Promise<void> => {
	const cards = config.cards.filter((card) => !card.skip?.includes(target));
	requireCaptures(cards.map((card) => card.capture));

	const outDir = path.join(DIST, "store", "store-assets", target);
	fs.rmSync(outDir, { force: true, recursive: true });
	fs.mkdirSync(outDir, { recursive: true });

	const { h, scale, w } = CANVAS[target];
	await withRenderer({ height: h, scale, width: w }, async (render) => {
		for (const [i, card] of cards.entries()) {
			// Dark ground then light, by position, so the rhythm survives a target skipping a card.
			const tone: Tone = i % 2 === 0 ? "dark" : "light";
			const screens: Screens = {
				dark: dataUri(captureFile(card.capture, "dark")),
				light: dataUri(captureFile(card.capture, "light")),
			};
			// biome-ignore lint/performance/noAwaitInLoops: one browser page renders the cards in order
			const png = await render(cardDocument(target, card, tone, screens, logo(tone)));
			const file = path.join(outDir, `${String(i + 1).padStart(2, "0")}-${card.name}.png`);
			await sharp(png).removeAlpha().png().toFile(file);
			console.log(`wrote ${path.relative(DIST, file)}`);
		}
	});
};

for (const target of targets) {
	// biome-ignore lint/performance/noAwaitInLoops: the targets share the dist folder and one browser, so they run in order
	await renderTarget(target);
}
