/**
 * The built-in `text` layout: the lockup, an eyebrow, a headline and a footer on the brand's ground, with a faint grid and an
 * accent glow. It is laid out for 1200 px wide and scaled by `width / 1200`, so it suits any share-card size. The fonts are the
 * `sans` and `mono` tokens (the brand's own font when a token is missing) and the colours the theme's roles and tokens.
 */
import { z } from "zod";
import type { Layout } from "../kit.ts";
import { colorToken, escapeHtml, fontToken, parseData, px } from "./shared.ts";

/** What a `text` card's `data` may hold. Only `headline` is required. */
export const textData = z.strictObject({
	/** The footer's right side, drawn in the accent colour, such as the site's address. */
	address: z.string().optional(),
	/** Colour token names: `border` for the grid (default `border`), `muted` for the footer text (default `textSecondary`). */
	colors: z.strictObject({ border: z.string().optional(), muted: z.string().optional() }).optional(),
	/** The small line above the headline, in the accent colour and the mono font. */
	eyebrow: z.string().optional(),
	/** The footer's left side. */
	facts: z.string().optional(),
	/** Font token names: `sans` for the text (default `sans`), `mono` for the eyebrow and footer (default `mono`). */
	fonts: z.strictObject({ mono: z.string().optional(), sans: z.string().optional() }).optional(),
	/** The main text of the card. */
	headline: z.string().min(1),
});
export type TextData = z.infer<typeof textData>;

/** The layout is drawn for this width; every length scales with `width / DESIGN_WIDTH`. */
const DESIGN_WIDTH = 1200;

export const textLayout: Layout = ({ brand, data, size }) => {
	const options = parseData("text", textData, data);
	const k = size.width / DESIGN_WIDTH;
	const { accent, background, ink } = brand.roles;
	const sansToken = options.fonts?.sans ?? ("sans" in brand.fonts ? "sans" : brand.font);
	const monoToken = options.fonts?.mono ?? ("mono" in brand.fonts ? "mono" : sansToken);
	const sans = fontToken(brand, "fonts.sans", sansToken);
	const mono = fontToken(brand, "fonts.mono", monoToken);
	const border = options.colors?.border
		? colorToken(brand, "colors.border", options.colors.border)
		: (brand.colors.border ?? `color-mix(in srgb, ${ink} 20%, transparent)`);
	const muted = options.colors?.muted
		? colorToken(brand, "colors.muted", options.colors.muted)
		: (brand.colors.textSecondary ?? ink);
	const eyebrow = options.eyebrow ? `<p class="eyebrow">${escapeHtml(options.eyebrow)}</p>` : "";
	const foot =
		options.facts || options.address
			? `\n<div class="foot"><span>${escapeHtml(options.facts ?? "")}</span><span class="signal">${escapeHtml(options.address ?? "")}</span></div>`
			: "";
	return `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:${px(size.width, 1)};height:${px(size.height, 1)};overflow:hidden;background:${background};color:${ink};font-family:"${sans}",sans-serif;
	position:relative;padding:${px(72, k)} ${px(80, k)};display:flex;flex-direction:column;justify-content:space-between}
.grid{position:absolute;inset:0;background-image:linear-gradient(${border} 1px,transparent 1px),linear-gradient(90deg,${border} 1px,transparent 1px);
	background-size:${px(44, k)} ${px(44, k)};opacity:.35;mask-image:radial-gradient(ellipse at 30% 40%,#000 10%,transparent 75%)}
.glow{position:absolute;width:${px(760, k)};height:${px(760, k)};left:${px(-180, k)};top:${px(-260, k)};background:radial-gradient(circle,color-mix(in oklab,${accent} 22%,transparent),transparent 65%)}
.lockup,.message,.foot{position:relative}
.lockup svg{height:${px(96, k)};width:auto;margin-left:${px(-8, k)}}
.signal{color:${accent}}
.eyebrow{font-family:"${mono}",monospace;font-weight:500;font-size:${px(22, k)};letter-spacing:.2em;text-transform:uppercase;color:${accent};margin-bottom:${px(22, k)}}
.headline{font-weight:700;font-size:${px(92, k)};line-height:1.02;letter-spacing:-.035em;max-width:${px(980, k)};text-wrap:balance}
.foot{display:flex;justify-content:space-between;font-family:"${mono}",monospace;font-weight:500;font-size:${px(21, k)};white-space:nowrap;gap:${px(40, k)};color:${muted}}
</style>
<div class="grid"></div><div class="glow"></div>
<div class="lockup">${brand.lockup}</div>
<div class="message">${eyebrow}<h1 class="headline">${escapeHtml(options.headline)}</h1></div>${foot}`;
};
