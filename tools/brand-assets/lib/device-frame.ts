/**
 * A device or window around one screenshot, drawn in HTML and CSS: no photos and no image files. Every frame takes its
 * screen shape from the screenshot, so the whole capture shows, uncropped.
 */

/** `fold` is the unfolded Duo, `folded` the closed one, `punch` an Android phone and `tablet` an Android tablet. */
export type DeviceKind = "browser" | "fold" | "folded" | "ipad" | "iphone" | "mac" | "punch" | "tablet" | "terminal" | "tv";

export type DeviceFrame = {
	readonly kind: DeviceKind;
	readonly width: number;
	/** Height / width of the screenshot. The device is sized around it. */
	readonly aspect: number;
	readonly tiltDeg: number;
	readonly left: number;
	readonly top: number;
	/** The title bar of a `browser` or `mac` window (default light). Devices and terminals ignore it. */
	readonly theme?: "dark" | "light";
	readonly zIndex?: number;
};

type SlabKind = "fold" | "folded" | "ipad" | "iphone" | "punch" | "tablet";
type WindowKind = "browser" | "mac" | "terminal";

type Button = readonly [side: "left" | "right" | "top", at: number, length: number];

/** A slab device. Every number is a share of the frame's width, except a button's place along the left or right side. */
type Slab = { readonly bezel: number; readonly buttons: readonly Button[]; readonly radius: number; readonly rim: number };

const SLABS: Readonly<Record<Exclude<SlabKind, "punch" | "tablet">, Slab>> = {
	fold: {
		bezel: 0.011,
		buttons: [
			["top", 0.73, 0.06],
			["top", 0.81, 0.06],
			["right", 0.29, 0.15],
		],
		radius: 0.075,
		rim: 0.009,
	},
	folded: { bezel: 0.022, buttons: [["right", 0.29, 0.15]], radius: 0.1, rim: 0.012 },
	ipad: {
		bezel: 0.036,
		buttons: [
			["top", 0.8, 0.09],
			["right", 0.07, 0.045],
			["right", 0.125, 0.045],
		],
		radius: 0.062,
		rim: 0.008,
	},
	iphone: {
		bezel: 0.034,
		buttons: [
			["left", 0.17, 0.035],
			["left", 0.24, 0.07],
			["left", 0.325, 0.07],
			["right", 0.27, 0.11],
		],
		radius: 0.165,
		rim: 0.014,
	},
};

/** The closed Duo's hinge, the TV's bezel, neck and stand, and the Android frames' bezel padding, as shares of the width. */
const SPINE = 0.024;
const TV = { bezel: 0.012, chin: 0.022, stand: 0.05 };
const ANDROID_PAD = { punch: 9 / 320, tablet: 16 / 760 };
/** A window's title bar height, in units of a window 1000 wide. */
const BAR: Readonly<Record<WindowKind, number>> = { browser: 62, mac: 40, terminal: 40 };

const isWindow = (kind: DeviceKind): kind is WindowKind => kind === "browser" || kind === "mac" || kind === "terminal";

/** The frame's height divided by its width around a screenshot of `aspect` (height / width). */
export const heightPerWidth = (kind: DeviceKind, aspect: number): number => {
	if (isWindow(kind)) {
		return aspect + BAR[kind] / 1000;
	}
	if (kind === "tv") {
		return (1 - 2 * TV.bezel) * aspect + TV.bezel + TV.chin + TV.stand;
	}
	if (kind === "punch" || kind === "tablet") {
		return (1 - 2 * ANDROID_PAD[kind]) * aspect + 2 * ANDROID_PAD[kind];
	}
	const pad = SLABS[kind].rim + SLABS[kind].bezel;
	return (kind === "folded" ? 1 - SPINE : 1) * ((1 - 2 * pad) * aspect + 2 * pad);
};

/** The share of the frame's width the screenshot takes: draw at `picture width / this` to keep every pixel. */
export const screenShare = (kind: DeviceKind): number => {
	if (isWindow(kind)) {
		return 1;
	}
	if (kind === "tv") {
		return 1 - 2 * TV.bezel;
	}
	if (kind === "punch" || kind === "tablet") {
		return 1 - 2 * ANDROID_PAD[kind];
	}
	const pad = SLABS[kind].rim + SLABS[kind].bezel;
	return (kind === "folded" ? 1 - SPINE : 1) * (1 - 2 * pad);
};

/** The device width whose frame is `height` tall around a screenshot of `aspect`. */
export const widthForHeight = (kind: DeviceKind, aspect: number, height: number): number => height / heightPerWidth(kind, aspect);

const METAL = "linear-gradient(135deg,#8d9094,#3b3e42 18%,#6c7075 50%,#34373b 82%,#80848a)";

const box = (style: string, content = ""): string => `<div style="position:absolute;${style}">${content}</div>`;
const screenshot = (src: string): string =>
	`<img src="${src}" alt="" style="display:block;width:100%;height:100%;object-fit:cover;object-position:top center" />`;
const lens = (x: number, y: number, d: number): string =>
	box(
		`left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;border-radius:50%;background:radial-gradient(circle,#1b2a4a 0 22%,#050608 45%,#15171a)`
	);

/** What sits on top of a slab's screen: the Dynamic Island, a camera, or the Duo's crease. */
const onScreen = (kind: keyof typeof SLABS, size: { h: number; pad: number; w: number }): string => {
	const { h, pad, w } = size;
	const screen = w - 2 * pad;
	if (kind === "iphone") {
		return box(
			`left:${pad + screen * 0.35}px;top:${pad + screen * 0.028}px;width:${screen * 0.3}px;height:${screen * 0.088}px;border-radius:999px;background:#000`
		);
	}
	if (kind === "ipad") {
		return lens(w / 2, pad / 2 + 1, w * 0.011);
	}
	if (kind === "folded") {
		return lens(w - pad - w * 0.11, pad + w * 0.11, w * 0.072);
	}
	return box(
		`left:${w / 2 - screen * 0.02}px;top:${pad}px;width:${screen * 0.04}px;height:${h - 2 * pad}px;background:linear-gradient(90deg,transparent,rgba(0,0,0,.07) 45%,rgba(255,255,255,.14) 55%,transparent)`
	);
};

const sideButton = ([side, at, length]: Button, w: number, h: number): string => {
	const t = w * 0.012;
	const place =
		side === "top"
			? `left:${at * w}px;top:${-t * 0.6}px;width:${length * w}px;height:${t}px`
			: `${side}:${-t * 0.6}px;top:${at * h}px;width:${t}px;height:${length * h}px`;
	return box(`${place};border-radius:${t / 2}px;background:#55595e`);
};

/** Metal rim, black bezel, screen. */
const slabBody = (kind: keyof typeof SLABS, src: string, w: number, aspect: number): string => {
	const { bezel, buttons, radius, rim } = SLABS[kind];
	const pad = (rim + bezel) * w;
	const h = (w - 2 * pad) * aspect + 2 * pad;
	const r = radius * w;
	return `<div style="position:relative;width:${w}px;height:${h}px">${buttons.map((button) => sideButton(button, w, h)).join("")}
		${box(`inset:0;border-radius:${r}px;background:${METAL}`)}
		${box(`inset:${rim * w}px;border-radius:${r - rim * w}px;background:#08090a`)}
		${box(`left:${pad}px;top:${pad}px;width:${w - 2 * pad}px;height:${h - 2 * pad}px;border-radius:${Math.max(r - pad, 2)}px;overflow:hidden;background:#fff`, screenshot(src))}
		${onScreen(kind, { h, pad, w })}</div>`;
};

/** The closed Duo is a slab with the other half's edge showing behind its left side. */
const foldedBody = (src: string, w: number, aspect: number): string => {
	const spine = w * SPINE;
	const bodyWidth = w - spine;
	const h = w * heightPerWidth("folded", aspect);
	return `<div style="position:relative;width:${w}px;height:${h}px">
		${box(`left:0;top:0;width:${w * 0.3}px;height:${h}px;border-radius:${w * 0.1}px;background:${METAL};box-shadow:inset ${spine * 0.45}px 0 ${spine * 0.3}px rgba(255,255,255,.18)`)}
		${box(`left:${spine}px;top:0`, slabBody("folded", src, bodyWidth, aspect))}</div>`;
};

const tvBody = (src: string, w: number, aspect: number): string => {
	const pad = TV.bezel * w;
	const screen = (w - 2 * pad) * aspect;
	const panel = screen + pad + TV.chin * w;
	return `<div style="position:relative;width:${w}px;height:${panel + TV.stand * w}px">
		${box(`left:0;top:0;width:${w}px;height:${panel}px;border-radius:${w * 0.009}px;background:#0b0c0e;box-shadow:inset 0 0 0 2px #4a4e53`)}
		${box(`left:${pad}px;top:${pad}px;width:${w - 2 * pad}px;height:${screen}px;overflow:hidden`, screenshot(src))}
		${box(`left:${w * 0.47}px;top:${panel}px;width:${w * 0.06}px;height:${w * 0.04}px;background:linear-gradient(90deg,#2b2e32,#6a6e74,#2b2e32)`)}
		${box(`left:${w * 0.36}px;top:${panel + w * 0.038}px;width:${w * 0.28}px;height:${w * 0.012}px;border-radius:${w * 0.006}px;background:#55595f`)}</div>`;
};

const windowBody = (kind: WindowKind, src: string, w: number, aspect: number, theme: "dark" | "light"): string => {
	const k = w / 1000;
	const dark = theme === "dark" || kind === "terminal";
	const dots = ["#FF5F57", "#FEBC2E", "#28C840"]
		.map((color) => `<span style="width:${13 * k}px;height:${13 * k}px;border-radius:50%;background:${color}"></span>`)
		.join("");
	// An empty address field: no URL is invented for the app.
	const field =
		kind === "browser"
			? `<span style="margin:0 auto;width:52%;height:${34 * k}px;border-radius:999px;background:${dark ? "#17181a" : "#fff"}"></span><span style="width:${55 * k}px"></span>`
			: "";
	return `<div style="width:${w}px;height:${w * heightPerWidth(kind, aspect)}px;border-radius:${12 * k}px;overflow:hidden;background:${dark ? "#26282b" : "#ececee"};box-shadow:0 0 0 1px rgba(0,0,0,.18)">
		<div style="height:${BAR[kind] * k}px;display:flex;align-items:center;gap:${8 * k}px;padding:0 ${16 * k}px">${dots}${field}</div>
		<div style="height:${w * aspect}px">${screenshot(src)}</div></div>`;
};

const PUNCH = (k: number): string =>
	`<div style="position:absolute;left:50%;top:${14 * k}px;width:${14 * k}px;height:${14 * k}px;margin-left:${-7 * k}px;border-radius:50%;background:#0A0D0F"></div>`;
const TABLET_CAMERA = (k: number, pad: number): string =>
	`<div style="position:absolute;left:50%;top:${pad / 2 - 4 * k}px;width:${8 * k}px;height:${8 * k}px;margin-left:${-4 * k}px;border-radius:50%;background:#0A0D0F;box-shadow:0 0 0 ${k}px #2A2F33"></div>`;

/** Where the frame stands on the page: its corner, size, tilt and layer. */
const placed = (frame: DeviceFrame, height: number): string =>
	`position:absolute;left:${frame.left}px;top:${frame.top}px;width:${frame.width}px;height:${height}px;transform:rotate(${frame.tiltDeg}deg);transform-origin:50% 50%;z-index:${frame.zIndex ?? 3}`;

const androidFrame = (src: string, frame: DeviceFrame, kind: "punch" | "tablet"): string => {
	const w = frame.width;
	const tablet = kind === "tablet";
	const k = w / (tablet ? 760 : 320);
	const pad = ANDROID_PAD[kind] * w;
	const h = Math.round(w * heightPerWidth(kind, frame.aspect));
	const camera = tablet ? TABLET_CAMERA(k, pad) : PUNCH(k);

	return `<div style="${placed(frame, h)};box-sizing:border-box;padding:${pad}px;border-radius:${(tablet ? 56 : 54) * k}px;background:#11171A;box-shadow:0 0 0 ${(tablet ? 3 : 2) * k}px #8C8B87,0 ${(tablet ? 50 : 30) * k}px ${(tablet ? 110 : 70) * k}px rgba(0,0,0,0.32)">
		${tablet ? camera : ""}<div style="position:relative;width:100%;height:100%;border-radius:${(tablet ? 40 : 45) * k}px;overflow:hidden;background:#F5F5F5">
			${tablet ? "" : camera}${screenshot(src)}
		</div>
	</div>`;
};

const body = (src: string, frame: DeviceFrame, kind: Exclude<DeviceKind, "punch" | "tablet">): string => {
	const { aspect, width } = frame;
	if (isWindow(kind)) {
		return windowBody(kind, src, width, aspect, frame.theme ?? "light");
	}
	if (kind === "tv") {
		return tvBody(src, width, aspect);
	}
	return kind === "folded" ? foldedBody(src, width, aspect) : slabBody(kind, src, width, aspect);
};

/**
 * One device or window holding the screenshot `src` (a data URI). Every measurement follows `width`, so the same frame
 * works at any size: store cards, the Play feature graphic, the share card.
 */
export const deviceFrame = (src: string, frame: DeviceFrame): string => {
	const { kind, width: w } = frame;
	if (kind === "tablet" || kind === "punch") {
		return androidFrame(src, frame, kind);
	}
	const shadow = `filter:drop-shadow(0 ${w * 0.035}px ${w * 0.045}px rgba(0,0,0,0.32))`;
	return `<div style="${placed(frame, w * heightPerWidth(kind, frame.aspect))};${shadow}">${body(src, frame, kind)}</div>`;
};
