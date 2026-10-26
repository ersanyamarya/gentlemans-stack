/** A phone or tablet drawn in HTML: a tilted bezel around one screenshot. Measured on a 320 pt phone or 760 pt iPad. */

type DeviceKind = "island" | "punch" | "tablet";

export type DeviceFrame = {
	readonly kind: DeviceKind;
	readonly width: number;
	/** Height / width of the screenshot. The device is sized around it, so the whole capture shows, uncropped. */
	readonly aspect: number;
	readonly tiltDeg: number;
	readonly left: number;
	readonly top: number;
	readonly zIndex?: number;
};

const ISLAND = (k: number): string =>
	`<div style="position:absolute;left:50%;top:${10 * k}px;width:${92 * k}px;height:${26 * k}px;margin-left:${-46 * k}px;border-radius:${13 * k}px;background:#0A0D0F"></div>`;
const PUNCH = (k: number): string =>
	`<div style="position:absolute;left:50%;top:${14 * k}px;width:${14 * k}px;height:${14 * k}px;margin-left:${-7 * k}px;border-radius:50%;background:#0A0D0F"></div>`;

/**
 * One tilted device holding the screenshot `src` (a data URI). `k` scales every bezel measurement from the size it was
 * drawn at, so the same frame works at any size: store cards, the Play feature graphic, the share card.
 */
/** The bezel padding as a share of the device width. */
const padShare = (kind: DeviceKind): number => (kind === "tablet" ? 16 / 760 : 9 / 320);

/** The device width whose frame is `height` tall around a screenshot of `aspect` (height / width). */
export const widthForHeight = (kind: DeviceKind, aspect: number, height: number): number => {
	const c = padShare(kind);
	return height / ((1 - 2 * c) * aspect + 2 * c);
};

export const deviceFrame = (src: string, frame: DeviceFrame): string => {
	const { kind, width: w, tiltDeg: tilt, left, top } = frame;
	const tablet = kind === "tablet";
	const k = w / (tablet ? 760 : 320);
	const pad = padShare(kind) * w;
	const h = Math.round((w - 2 * pad) * frame.aspect + 2 * pad);
	const outerR = (tablet ? 56 : 54) * k;
	const innerR = (tablet ? 40 : 45) * k;
	const camera = { island: ISLAND(k), punch: PUNCH(k), tablet: "" }[kind];

	return `<div style="position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;transform:rotate(${tilt}deg);transform-origin:50% 50%;z-index:${frame.zIndex ?? 3};box-sizing:border-box;padding:${pad}px;border-radius:${outerR}px;background:#11171A;box-shadow:0 0 0 ${(tablet ? 3 : 2) * k}px #8C8B87,0 ${(tablet ? 50 : 30) * k}px ${(tablet ? 110 : 70) * k}px rgba(0,0,0,0.32)">
		<div style="position:relative;width:100%;height:100%;border-radius:${innerR}px;overflow:hidden;background:#F5F5F5">
			${camera}<img src="${src}" alt="" style="display:block;width:100%;height:100%;object-fit:cover;object-position:top center" />
		</div>
	</div>`;
};
