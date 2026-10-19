/**
 * The store-listing design: one self-contained card per screenshot, rendered from HTML/CSS in Chromium. The layouts are a
 * fixed set shared by every app (a new layout is a change here, never a per-app template): `variant` left/center/right,
 * `cover` (brand lockup, two devices), `pair` (both themes) and `callout` (a crop of the capture in front of a phone),
 * on a phone, tablet or Mac window frame.
 *
 * Each card has a headline, one short line and one device bleeding off the bottom. Cards alternate between a dark
 * ground (the device shows the light theme) and a light ground (the device shows the dark theme), so both themes get
 * shown. Colours and the font come from the design tokens (tokens.ts), the copy from the config.
 *
 * Design canvas, in points: iPhone 440x956 @3x, Android 360x640 @3x, iPad 1032x1376 @2x, Mac 1440x900 @2x. Every
 * number below is in canvas points, so a card renders the same at any output scale.
 */
import type { Card, StoreTarget, Tone, Variant } from "./config.ts";
import type { Context } from "./context.ts";
import { deviceFrame, PHONE_ASPECT, TABLET_ASPECT } from "./device-frame.ts";

/** iPad and the Play tablet sets share a layout: both show the iPad captures in a tablet frame. */
export const isTablet = (target: StoreTarget): boolean => target === "ipad" || target === "android-tablet";

type Canvas = { readonly h: number; readonly scale: number; readonly w: number };

export const CANVAS: Readonly<Record<StoreTarget, Canvas>> = {
	android: { h: 640, scale: 3, w: 360 },
	"android-tablet": { h: 1376, scale: 2, w: 1032 },
	ios: { h: 956, scale: 3, w: 440 },
	ipad: { h: 1376, scale: 2, w: 1032 },
	macos: { h: 900, scale: 2, w: 1440 },
};

/** Both themes of one screen as PNG data URIs, and the capture's height over width. */
export type Screens = { readonly aspect: number; readonly dark: string; readonly light: string };

/** What a Mac capture's own title bar takes: 64 px of a 2880 px wide capture. The card draws its own bar instead. */
const MAC_TITLE_SHARE = 64 / 2880;

export const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** Escapes, then turns `*word*` into the accent span and `\n` into a line break. */
export const titleHtml = (ctx: Context, title: string, tone: Tone): string =>
	escapeHtml(title)
		.replace(/\*(.+?)\*/g, `<span style="color:${ctx.brand.palette[tone].accent}">$1</span>`)
		.replaceAll("\n", "<br>");

/** The card ground: an accent glow in a corner over a background-to-surface gradient. */
export const ground = (ctx: Context, tone: Tone): string => {
	const colors = ctx.brand.palette[tone];
	return [
		`radial-gradient(120% 62% at 88% -4%, color-mix(in srgb, ${colors.accent} 22%, transparent), transparent 58%)`,
		`linear-gradient(180deg, ${colors.background} 0%, ${colors.surface} 100%)`,
	].join(",");
};

/** The document head every render shares: reset, bundled font, body size and colour. */
export const documentHead = (ctx: Context, size: { readonly h: number; readonly w: number }, background: string): string =>
	`<meta charset="utf-8"><style>${ctx.brand.fontFaces}
*{margin:0;padding:0;box-sizing:border-box}
body{width:${size.w}px;height:${size.h}px;overflow:hidden;font-family:${ctx.brand.fontFamily};background:${background}}</style>`;

const img = (src: string, style: string): string => `<img src="${src}" alt="" style="${style}" />`;

const edge = (ctx: Context, tone: Tone, share: number): string =>
	`color-mix(in srgb, ${ctx.brand.palette[tone].text} ${share}%, transparent)`;

type Callout = NonNullable<Card["callout"]>;

/** The crop of `src` shown in a box `callout.width` of the canvas wide; the box height follows the capture's aspect. */
const calloutHtml = (ctx: Context, src: string, aspect: number, callout: Callout, canvas: Canvas, tone: Tone): string => {
	const [fx, fy, fw, fh] = callout.rect;
	const w = callout.width * canvas.w;
	const imgW = w / fw;
	const imgH = imgW * aspect;
	const h = fh * imgH;
	return `<div style="position:absolute;left:${callout.left * canvas.w}px;top:${callout.top * canvas.h}px;width:${w}px;height:${h}px;z-index:6;border-radius:${canvas.w * 0.045}px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px ${edge(ctx, tone, 14)},0 ${canvas.w * 0.04}px ${canvas.w * 0.11}px rgba(0,0,0,0.42)">
		${img(src, `position:absolute;left:${-fx * imgW}px;top:${-fy * imgH}px;width:${imgW}px;height:${imgH}px`)}
	</div>`;
};

/** A Mac window: our own title bar over the capture, whose own title bar is cropped away. */
const macWindow = (
	ctx: Context,
	src: string,
	aspect: number,
	theme: Tone,
	opts: { left: number; top: number; width: number; z: number }
): string => {
	const bar = ctx.brand.palette[theme].surface;
	const crop = MAC_TITLE_SHARE * opts.width;
	const dot = (color: string): string => `<span style="width:11px;height:11px;border-radius:50%;background:${color}"></span>`;
	return `<div style="position:absolute;left:${opts.left}px;top:${opts.top}px;width:${opts.width}px;z-index:${opts.z};border-radius:14px;overflow:hidden;background:${bar};box-shadow:0 0 0 1px ${edge(ctx, theme, 14)},0 40px 110px rgba(0,0,0,0.46)">
		<div style="height:28px;display:flex;align-items:center;gap:8px;padding-left:14px;background:${bar}">${dot("#FF5F57")}${dot("#FEBC2E")}${dot("#28C840")}</div>
		<div style="width:${opts.width}px;height:${aspect * opts.width - crop}px;overflow:hidden">${img(src, `display:block;width:${opts.width}px;margin-top:${-crop}px`)}</div>
	</div>`;
};

const phoneKind = (target: StoreTarget): "island" | "punch" => (target === "android" ? "punch" : "island");

type Placed = { left: number; tilt: number; top: number; width: number; z: number };

const TILT: Readonly<Record<Variant, number>> = { center: 0, left: -3, right: 3 };

/** Left edge in canvas points: centred, or pushed off the right or left edge. */
const placedLeft = (variant: Variant, w: number, width: number): number => {
	if (variant === "center") {
		return (w - width) / 2;
	}
	return variant === "right" ? w - width * 0.94 : -width * 0.06;
};

/** Where a single device starts, as a share of the canvas height. */
const DEVICE_TOP: Readonly<Record<StoreTarget, number>> = {
	android: 0.33,
	"android-tablet": 0.43,
	ios: 0.3,
	ipad: 0.43,
	macos: 0.3,
};

/** The cover headline is longer than the others, so each canvas sets it smaller to stay on two lines. */
const COVER_TITLE_SCALE: Readonly<Record<StoreTarget, number>> = {
	android: 0.7,
	"android-tablet": 0.6,
	ios: 0.86,
	ipad: 0.6,
	macos: 1,
};

/** Device placement for the single-device cards, in canvas points. */
const place = (target: StoreTarget, variant: Variant): Placed => {
	const { h, w } = CANVAS[target];
	const width = Math.round(w * 0.8);
	const top = Math.round(h * DEVICE_TOP[target]);
	return { left: placedLeft(variant, w, width), tilt: TILT[variant], top, width, z: 3 };
};

const frameHtml = (target: StoreTarget, src: string, p: Placed): string =>
	deviceFrame(src, {
		aspect: isTablet(target) ? TABLET_ASPECT : PHONE_ASPECT,
		kind: isTablet(target) ? "tablet" : phoneKind(target),
		left: p.left,
		tiltDeg: p.tilt,
		top: p.top,
		width: p.width,
		zIndex: p.z,
	});

type CopyMetrics = { bodySize: number; k: number; pad: number; titleSize: number; top: number };

/** Type sizes and offsets for a target's copy, in canvas points. The Mac canvas uses fixed sizes; the others scale from 440 pt. */
const copyMetrics = (card: Card, target: StoreTarget): CopyMetrics => {
	if (target === "macos") {
		return { bodySize: 24, k: 1, pad: 88, titleSize: 66, top: 76 };
	}
	const k = CANVAS[target].w / 440;
	const coverScale = COVER_TITLE_SCALE[target];
	return { bodySize: 17 * k, k, pad: 28 * k, titleSize: 46 * k * (card.cover ? coverScale : 1), top: 62 * k };
};

/** The wording for a target: tablet and desktop variants where the phone copy would overclaim. */
const bodyFor = (card: Card, target: StoreTarget): string => {
	if (isTablet(target) && card.bodyTablet) {
		return card.bodyTablet;
	}
	if (target === "macos" && card.bodyDesktop) {
		return card.bodyDesktop;
	}
	return card.body;
};

/** The brand lockup: icon and the upper-cased brand name, shown on a cover card and on the banners. */
export const lockup = (
	ctx: Context,
	logoSrc: string,
	tone: Tone,
	size: { readonly gap: number; readonly icon: number; readonly radius: number; readonly text: number }
): string =>
	`<div style="display:flex;align-items:center;gap:${size.gap}px">
		${img(logoSrc, `width:${size.icon}px;height:${size.icon}px;border-radius:${size.radius}px`)}
		<span style="font-size:${size.text}px;font-weight:700;letter-spacing:0.14em;color:${ctx.brand.palette[tone].text}">${escapeHtml(ctx.config.app.brandName.toUpperCase())}</span>
	</div>`;

const copyBlock = (ctx: Context, card: Card, tone: Tone, target: StoreTarget, logoSrc: string): string => {
	const mac = target === "macos";
	const { bodySize, k, pad, titleSize, top } = copyMetrics(card, target);
	const colors = ctx.brand.palette[tone];
	const mark = card.cover
		? `<div style="margin-bottom:${mac ? 30 : 22 * k}px">${lockup(ctx, logoSrc, tone, mac ? { gap: 12, icon: 52, radius: 12, text: 30 } : { gap: 12 * k, icon: 40 * k, radius: 9 * k, text: 24 * k })}</div>`
		: "";
	return `<div id="copy" style="position:absolute;left:${pad}px;top:${top}px;width:${mac ? 760 : CANVAS[target].w - 2 * pad}px;z-index:7">
		${mark}
		<h1 style="margin:0;font-size:${titleSize}px;line-height:1.05;font-weight:700;letter-spacing:-0.025em;color:${colors.text}">${titleHtml(ctx, card.title, tone)}</h1>
		<p style="margin:${mac ? 20 : 14 * k}px 0 0;max-width:${mac ? 640 : 360 * k}px;font-size:${bodySize}px;line-height:1.42;font-weight:600;color:${colors.body}">${escapeHtml(bodyFor(card, target))}</p>
	</div>`;
};

/** The cover and pair layout: the same screen twice, in both themes, overlapping. */
const coverDevices = (ctx: Context, target: StoreTarget, screens: Screens): string => {
	const { h, w } = CANVAS[target];
	if (target === "macos") {
		return (
			macWindow(ctx, screens.dark, screens.aspect, "dark", { left: 70, top: 500, width: 900, z: 2 }) +
			macWindow(ctx, screens.light, screens.aspect, "light", { left: 420, top: 560, width: 1000, z: 3 })
		);
	}
	const tablet = isTablet(target);
	const width = Math.round(w * (tablet ? 0.6 : 0.56));
	const back = { left: w * (tablet ? 0.4 : 0.42), tilt: 6, top: h * (tablet ? 0.56 : 0.5), width, z: 2 };
	const front = { left: w * (tablet ? 0.04 : 0.05), tilt: -6, top: h * (tablet ? 0.5 : 0.45), width, z: 3 };
	return frameHtml(target, screens.dark, back) + frameHtml(target, screens.light, front);
};

/** A complete HTML document for one card at one size. `tone` picks the ground; the device shows the other theme. */
export const cardDocument = (
	ctx: Context,
	target: StoreTarget,
	card: Card,
	tone: Tone,
	screens: Screens,
	logoSrc: string
): string => {
	const canvas = CANVAS[target];
	const shown = tone === "dark" ? screens.light : screens.dark;
	const shownTheme: Tone = tone === "dark" ? "light" : "dark";
	let devices: string;
	if (card.cover || card.pair) {
		devices = coverDevices(ctx, target, screens);
	} else if (target === "macos") {
		devices = macWindow(ctx, shown, screens.aspect, shownTheme, { left: 88, top: 330, width: 1264, z: 3 });
	} else {
		devices = frameHtml(target, shown, place(target, card.variant));
	}
	// A callout is a crop of the device's own capture, so it shows the theme opposite to the ground. Phones only.
	const callout =
		card.callout && !(card.cover || card.pair) && (target === "ios" || target === "android")
			? calloutHtml(ctx, shown, screens.aspect, card.callout, canvas, tone)
			: "";

	return `<!doctype html><html><head>${documentHead(ctx, canvas, ctx.brand.palette[tone].background)}</head><body>
<div style="position:absolute;inset:0;background:${ground(ctx, tone)}"></div>
${copyBlock(ctx, card, tone, target, logoSrc)}
<div id="devices" style="position:absolute;inset:0">${devices}${callout}</div>
<script>
// A long line of copy must never run into the devices: if it would, move them down (they bleed off the bottom anyway).
document.fonts.ready.then(() => {
	const copyBottom = document.getElementById("copy").getBoundingClientRect().bottom;
	const stage = document.getElementById("devices");
	const top = Math.min(...[...stage.children].map((el) => el.getBoundingClientRect().top));
	const gap = ${Math.round(canvas.w * 0.03)};
	if (top < copyBottom + gap) stage.style.transform = "translateY(" + (copyBottom + gap - top) + "px)";
});
</script>
</body></html>`;
};
