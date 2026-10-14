/**
 * One self-contained store card per screenshot, rendered from HTML/CSS in Chromium. Each card has a headline, one short
 * line and one device bleeding off the bottom. Cards alternate between a dark ground (the device shows the light theme)
 * and a light ground (the device shows the dark theme), so both themes get shown. The accent colour, the grounds and the
 * text colours all come from the design tokens (see config.ts).
 *
 * Canvas sizes are in points: iPhone 440x956 @3x, Android 360x640 @3x.
 */
import { type Card, config, type Palette, palette, type StoreTarget, type Tone } from "./config.ts";
import { deviceFrame, PHONE_ASPECT } from "./device-frame.ts";

const TILT: Readonly<Record<Card["variant"], number>> = { center: 0, left: -3, right: 3 };

/** Left edge in canvas points: centred, or pushed off the right or left edge. */
const placedLeft = (variant: Card["variant"], w: number, width: number): number => {
	if (variant === "center") {
		return (w - width) / 2;
	}
	return variant === "right" ? w - width * 0.94 : -width * 0.06;
};

export const CANVAS: Readonly<Record<StoreTarget, { readonly h: number; readonly scale: number; readonly w: number }>> = {
	android: { h: 640, scale: 3, w: 360 },
	ios: { h: 956, scale: 3, w: 440 },
};

/** Both themes of one screen, as PNG data URIs. */
export type Screens = { readonly dark: string; readonly light: string };

export const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** Escapes, then turns `*word*` into the accent span and `\n` into a line break. */
export const titleHtml = (title: string, tone: Tone): string =>
	escapeHtml(title)
		.replace(/\*(.+?)\*/g, `<span style="color:${palette[tone].accent}">$1</span>`)
		.replaceAll("\n", "<br>");

const ground = (tone: Tone): string => {
	const colors = palette[tone];
	return [
		`radial-gradient(120% 62% at 88% -4%, color-mix(in srgb, ${colors.accent} 22%, transparent), transparent 58%)`,
		`linear-gradient(180deg, ${colors.background} 0%, ${colors.surface} 100%)`,
	].join(",");
};

/** Device placement in canvas points: centred, or bleeding off one edge with a slight tilt. */
const placement = (target: StoreTarget, variant: Card["variant"]) => {
	const { h, w } = CANVAS[target];
	const width = Math.round(w * 0.8);
	const top = Math.round(h * (target === "android" ? 0.33 : 0.3));
	const tiltDeg = TILT[variant];
	const left = placedLeft(variant, w, width);
	return { aspect: PHONE_ASPECT, camera: target === "android" ? "punch" : "island", left, tiltDeg, top, width, zIndex: 3 } as const;
};

const coverDevices = (target: StoreTarget, screens: Screens): string => {
	const { h, w } = CANVAS[target];
	const width = Math.round(w * 0.56);
	const camera = target === "android" ? "punch" : "island";
	const back = { aspect: PHONE_ASPECT, camera, left: w * 0.42, tiltDeg: 6, top: h * 0.5, width, zIndex: 2 } as const;
	const front = { aspect: PHONE_ASPECT, camera, left: w * 0.05, tiltDeg: -6, top: h * 0.45, width, zIndex: 3 } as const;
	return deviceFrame(screens.dark, back) + deviceFrame(screens.light, front);
};

const copyMetrics = (card: Card, target: StoreTarget) => {
	const k = CANVAS[target].w / 440;
	// The cover headline runs longer than the others, so it is set smaller to stay on two lines.
	const coverScale = target === "android" ? 0.7 : 0.86;
	return { bodySize: 17 * k, k, pad: 28 * k, titleSize: 46 * k * (card.cover ? coverScale : 1), top: 62 * k };
};

const brandMark = (
	logoSrc: string,
	tone: Tone,
	k: number
): string => `<div style="display:flex;align-items:center;gap:${12 * k}px;margin-bottom:${22 * k}px">
	<img src="${logoSrc}" alt="" style="width:${40 * k}px;height:${40 * k}px;border-radius:${9 * k}px" />
	<span style="font-size:${24 * k}px;font-weight:800;letter-spacing:0.14em;color:${palette[tone].text}">${escapeHtml(config.app.brandName.toUpperCase())}</span>
</div>`;

const copyBlock = (card: Card, tone: Tone, target: StoreTarget, logoSrc: string, colors: Palette[Tone]): string => {
	const { bodySize, k, pad, titleSize, top } = copyMetrics(card, target);
	const mark = card.cover ? brandMark(logoSrc, tone, k) : "";
	return `<div id="copy" style="position:absolute;left:${pad}px;top:${top}px;width:${CANVAS[target].w - 2 * pad}px;z-index:7">
	${mark}
	<h1 style="margin:0;font-size:${titleSize}px;line-height:1.05;font-weight:800;letter-spacing:-0.025em;color:${colors.text}">${titleHtml(card.title, tone)}</h1>
	<p style="margin:${14 * k}px 0 0;max-width:${360 * k}px;font-size:${bodySize}px;line-height:1.42;font-weight:600;color:${colors.body}">${escapeHtml(card.body)}</p>
</div>`;
};

/** A complete HTML document for one card at one size. `tone` picks the ground; the device shows the other theme. */
export const cardDocument = (target: StoreTarget, card: Card, tone: Tone, screens: Screens, logoSrc: string): string => {
	const { h, w } = CANVAS[target];
	const shown = tone === "dark" ? screens.light : screens.dark;
	const devices = card.cover || card.pair ? coverDevices(target, screens) : deviceFrame(shown, placement(target, card.variant));
	const { fontsHref } = config.brand;
	const colors = palette[tone];

	return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${fontsHref}">
<style>*{margin:0;padding:0;box-sizing:border-box}
body{width:${w}px;height:${h}px;overflow:hidden;font-family:${config.brand.fontFamily};background:${colors.background}}</style></head><body>
<div style="position:absolute;inset:0;background:${ground(tone)}"></div>
${copyBlock(card, tone, target, logoSrc, colors)}
<div id="devices" style="position:absolute;inset:0">${devices}</div>
<script>
// If a long line of copy would run into the device, move the devices down. They bleed off the bottom anyway.
document.fonts.ready.then(() => {
	const copyBottom = document.getElementById("copy").getBoundingClientRect().bottom;
	const stage = document.getElementById("devices");
	const top = Math.min(...[...stage.children].map((el) => el.getBoundingClientRect().top));
	const gap = ${Math.round(w * 0.03)};
	if (top < copyBottom + gap) stage.style.transform = "translateY(" + (copyBottom + gap - top) + "px)";
});
</script>
</body></html>`;
};
