import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import type { DeviceKind } from "./device-frame.ts";
import { deviceFrame, heightPerWidth, screenShare } from "./device-frame.ts";

/** The `--frame` names, and the frame each one draws. */
export const FRAMES = {
	android: "punch",
	"android-tablet": "tablet",
	browser: "browser",
	duo: "fold",
	"duo-closed": "folded",
	ipad: "ipad",
	iphone: "iphone",
	mac: "mac",
	terminal: "terminal",
	tv: "tv",
} as const satisfies Record<string, DeviceKind>;

export type FrameName = keyof typeof FRAMES;

export const isFrameName = (name: string): name is FrameName => Object.hasOwn(FRAMES, name);

/** The parts of a `captures/index.json` (stack-capture) that choose a frame. */
const captureIndex = z.object({
	driver: z.string(),
	screenshots: z.array(
		z.object({
			device: z.string(),
			file: z.string(),
			height: z.number().positive(),
			kind: z.string(),
			theme: z.enum(["dark", "light"]),
			width: z.number().positive(),
		})
	),
});

type Shot = z.infer<typeof captureIndex>["screenshots"][number];

/** The frame for one captured picture, or undefined when its kind has none. */
export const frameFor = (driver: string, shot: Shot): FrameName | undefined => {
	const aspect = shot.height / shot.width;
	switch (shot.kind) {
		case "ios-simulator":
			if (shot.device.startsWith("ipad")) {
				return "ipad";
			}
			if (shot.device.startsWith("duo")) {
				return aspect < 1 ? "duo" : "duo-closed";
			}
			return "iphone";
		case "android-emulator":
			if (shot.device.startsWith("tv")) {
				return "tv";
			}
			// A tablet is squarer than any phone.
			return aspect > 1.7 || aspect < 1 / 1.7 ? "android" : "android-tablet";
		case "browser":
			// The VS Code driver reports `browser`, but what it shows is the editor's window.
			return driver === "vscode" ? "mac" : "browser";
		case "mac-window":
		case "offscreen":
			return "mac";
		case "terminal":
			return "terminal";
		default:
			return undefined;
	}
};

export type FrameJob = {
	readonly frame: FrameName;
	readonly input: string;
	readonly output: string;
	readonly theme: Shot["theme"];
};

const themeOf = (file: string): Shot["theme"] => (path.basename(path.dirname(file)) === "dark" ? "dark" : "light");

/**
 * What to frame: every picture listed in a captures folder's `index.json`, or one picture file. Outputs go to `out`,
 * else to a `framed` folder beside the captures folder or the file.
 */
export const planFrames = (inputs: readonly string[], opts: { frame?: FrameName; out?: string }): FrameJob[] =>
	inputs.flatMap((input) => {
		if (!fs.existsSync(input)) {
			throw new Error(`${input} does not exist.`);
		}
		if (!fs.statSync(input).isDirectory()) {
			if (!opts.frame) {
				throw new Error(`--frame=<name> is needed for a picture file: ${input}`);
			}
			const out = opts.out ?? path.join(path.dirname(input), "framed");
			return [{ frame: opts.frame, input, output: path.join(out, path.basename(input)), theme: themeOf(input) }];
		}
		const indexFile = path.join(input, "index.json");
		if (!fs.existsSync(indexFile)) {
			throw new Error(`${input} has no index.json. Pass the captures folder stack-capture wrote, or picture files.`);
		}
		const index = captureIndex.parse(JSON.parse(fs.readFileSync(indexFile, "utf8")));
		const out = opts.out ?? path.join(path.dirname(path.resolve(input)), "framed");
		return index.screenshots.map((shot) => {
			const frame = opts.frame ?? frameFor(index.driver, shot);
			if (!frame) {
				throw new Error(`No frame for a "${shot.kind}" picture (${shot.file}). Pass --frame=<name>.`);
			}
			return { frame, input: path.join(input, shot.file), output: path.join(out, shot.file), theme: shot.theme };
		});
	});

/** A see-through corner means the picture already has its own window and shadow (a Mac window capture). */
const hasOwnWindow = async (file: string): Promise<boolean> => {
	const { data } = await sharp(file).ensureAlpha().extract({ height: 1, left: 0, top: 0, width: 1 }).raw().toBuffer({
		resolveWithObject: true,
	});
	return data[3] === 0;
};

/** The page around one framed picture, sized so the screenshot keeps its own pixels, with room for the shadow. */
export const framePage = async (job: FrameJob): Promise<{ height: number; html: string; width: number } | undefined> => {
	if (job.frame === "mac" && (await hasOwnWindow(job.input))) {
		return undefined;
	}
	const { height, width } = await sharp(job.input).metadata();
	if (!(height && width)) {
		throw new Error(`Cannot read the size of ${job.input}.`);
	}
	const kind = FRAMES[job.frame];
	const aspect = height / width;
	const frameWidth = Math.round(width / screenShare(kind));
	const margin = Math.round(frameWidth * 0.1);
	const src = `data:image/png;base64,${fs.readFileSync(job.input).toString("base64")}`;
	const device = deviceFrame(src, {
		aspect,
		kind,
		left: margin,
		theme: job.theme,
		tiltDeg: 0,
		top: margin,
		width: frameWidth,
	});
	return {
		height: Math.ceil(frameWidth * heightPerWidth(kind, aspect)) + 2 * margin,
		html: `<!doctype html><body style="margin:0">${device}</body>`,
		width: frameWidth + 2 * margin,
	};
};
