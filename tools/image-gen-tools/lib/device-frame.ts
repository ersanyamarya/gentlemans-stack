/** A phone drawn in HTML: a tilted bezel around one screenshot. Measured on a 320 pt-wide phone and scaled to `width`. */

export type CameraKind = "island" | "punch";

export type DeviceFrame = {
	readonly camera: CameraKind;
	/** Height / width of the whole device. */
	readonly aspect: number;
	readonly left: number;
	readonly tiltDeg: number;
	readonly top: number;
	readonly width: number;
	readonly zIndex: number;
};

/** The iPhone and Pixel-style phone proportions the store cards use. */
export const PHONE_ASPECT = 700 / 320;

export const deviceFrame = (screenSrc: string, frame: DeviceFrame): string => {
	const { aspect, camera, left, tiltDeg, top, width, zIndex } = frame;
	const k = width / 320;
	const height = Math.round(width * aspect);
	const pad = 9 * k;
	const outerRadius = 54 * k;
	const innerRadius = 45 * k;

	const cameraHtml =
		camera === "island"
			? `<div style="position:absolute;left:50%;top:${10 * k}px;width:${92 * k}px;height:${26 * k}px;margin-left:${-46 * k}px;border-radius:${13 * k}px;background:#0A0D0F"></div>`
			: `<div style="position:absolute;left:50%;top:${14 * k}px;width:${14 * k}px;height:${14 * k}px;margin-left:${-7 * k}px;border-radius:50%;background:#0A0D0F"></div>`;

	return `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;transform:rotate(${tiltDeg}deg);transform-origin:50% 50%;z-index:${zIndex};box-sizing:border-box;padding:${pad}px;border-radius:${outerRadius}px;background:#11171A;box-shadow:0 0 0 ${2 * k}px #8C8B87,0 ${30 * k}px ${70 * k}px rgba(9,35,43,0.32)">
		<div style="position:relative;width:100%;height:100%;border-radius:${innerRadius}px;overflow:hidden;background:#F5FAFC">
			${cameraHtml}<img src="${screenSrc}" alt="" style="display:block;width:100%;height:100%;object-fit:cover;object-position:top center" />
		</div>
	</div>`;
};
