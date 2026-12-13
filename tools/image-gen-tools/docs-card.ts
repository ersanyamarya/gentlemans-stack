/**
 * The docs site's share card, apps/docs/public/og-image.png (1200x630): the hat lockup, the landing eyebrow, headline, and address.
 * It reads the mark from docs/brand/mark.svg so a brand change updates every app. Regenerate favicons with:
 *   pnpm nx run image-gen-tools:website -- --app=docs
 *
 * Usage: pnpm nx run image-gen-tools:docs-card
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { REPO_ROOT } from "./lib/context.ts";
import { withRenderer } from "./lib/render.ts";

const SIZE = { height: 630, scale: 2, width: 1200 };
const TARGET = path.join(REPO_ROOT, "apps/docs/public/og-image.png");
const FONTS_DIR = path.join(REPO_ROOT, "ui-libs/design-tokens/fonts");
const MARK_SVG = path.join(REPO_ROOT, "docs/brand/mark.svg");
const HEADLINE = "Good manners for AI-native code.";
const EYEBROW = "Vibing with values";
const FACTS = "web · mobile · APIs · sign-in · admin · workspaces";
const ADDRESS = "gentlemans-stack.sanyamarya.com";

const tokens = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "ui-libs/design-tokens/src/tokens.json"), "utf8")) as {
	color: { dark: Record<string, string> };
};
const { accent, background, border, text, textSecondary } = tokens.color.dark;

const face = (family: string, file: string, weight: number): string => {
	const data = fs.readFileSync(path.join(FONTS_DIR, file)).toString("base64");
	return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/ttf;base64,${data}) format("truetype")}`;
};

/** SVG markup for the lockup, with the mark taken from the central SVG. */
const MARK_GROUP = /<g[^>]*>([\s\S]*)<\/g>/;
const lockupSvg = (): string => {
	const mark = fs.readFileSync(MARK_SVG, "utf8");
	// Extract the <g> from the mark, then wrap it with classes for token colours.
	const match = MARK_GROUP.exec(mark);
	if (!match) {
		throw new Error("Could not find <g> element in mark.svg");
	}
	const [, group] = match;
	// The mark has a black fill for the shape; the accent band is #FF0000 (replaced by accent in brand-icons.config.json).
	// Return it with token-coloured backgrounds for the card.
	return `<svg viewBox="0 0 96 96"><g style="fill:${text};transform:translate(48 55) rotate(-28)">${group}</g><rect fill="${accent}" height="6" width="42" x="-21" y="-19"/></svg>`;
};

const html = `<!doctype html><meta charset="utf-8"><style>
${face("Inter", "Inter-Bold.ttf", 700)}
${face("Inter", "Inter-SemiBold.ttf", 600)}
${face("JetBrains Mono", "JetBrainsMono-Medium.ttf", 500)}
*{margin:0;box-sizing:border-box}
body{width:${SIZE.width}px;height:${SIZE.height}px;overflow:hidden;background:${background};color:${text};font-family:Inter,sans-serif;
	position:relative;padding:72px 80px;display:flex;flex-direction:column;justify-content:space-between}
.grid{position:absolute;inset:0;background-image:linear-gradient(${border} 1px,transparent 1px),linear-gradient(90deg,${border} 1px,transparent 1px);
	background-size:44px 44px;opacity:.35;mask-image:radial-gradient(ellipse at 30% 40%,#000 10%,transparent 75%)}
.glow{position:absolute;width:760px;height:760px;left:-180px;top:-260px;background:radial-gradient(circle,color-mix(in oklab,${accent} 22%,transparent),transparent 65%)}
.lockup,.message,.foot{position:relative}
.lockup{display:flex;align-items:center;gap:6px;font-weight:700;font-size:44px;letter-spacing:-.02em}
.lockup svg{width:88px;height:88px;margin-left:-14px}
.signal{color:${accent}}
.eyebrow{font-family:"JetBrains Mono",monospace;font-weight:500;font-size:22px;letter-spacing:.2em;text-transform:uppercase;color:${accent};margin-bottom:22px}
.headline{font-weight:700;font-size:92px;line-height:1.02;letter-spacing:-.035em;max-width:980px;text-wrap:balance}
.foot{display:flex;justify-content:space-between;font-family:"JetBrains Mono",monospace;font-weight:500;font-size:21px;white-space:nowrap;gap:40px;color:${textSecondary}}
</style>
<div class="grid"></div><div class="glow"></div>
<div class="lockup">${lockupSvg()}<span>Gentleman's <span class="signal">Stack</span></span></div>
<div class="message"><p class="eyebrow">${EYEBROW}</p><h1 class="headline">${HEADLINE}</h1></div>
<div class="foot"><span>${FACTS}</span><span class="signal">${ADDRESS}</span></div>`;

const png = await withRenderer(SIZE, (render) => render(html));
await sharp(png).resize(SIZE.width, SIZE.height, { kernel: "lanczos3" }).png({ compressionLevel: 9 }).toFile(TARGET);
