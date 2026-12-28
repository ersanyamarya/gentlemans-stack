import fs from "node:fs";
import path from "node:path";
import { isStillOrBlank } from "../checks.ts";
import type { ProgramRunner } from "../devices/program.ts";
import type { Recording } from "./encode.ts";

export type FramesOptions = {
	/** The folder the harness wrote `000000.png` and on into. */
	dir: string;
	/** The intermediate file to make, the same as a recorder would. */
	file: string;
	fps: number;
	label: string;
	programs: ProgramRunner;
	/** The count the harness sent with `journey-end`. */
	reported: number | undefined;
};

const frameName = (index: number): string => `${String(index).padStart(6, "0")}.png`;

/** Width and height from a PNG's first chunk, as one string to compare. */
const pngSize = (file: string): string => {
	const header = fs.readFileSync(file).subarray(16, 24);
	return header.length === 8 ? `${header.readUInt32BE(0)}x${header.readUInt32BE(4)}` : "unreadable";
};

/** SPEC 6.4: the numbered frames of a journey, checked and joined losslessly at a fixed rate. */
export const joinFrames = async (options: FramesOptions): Promise<Recording> => {
	const { dir, file, fps, label, programs, reported } = options;
	const found = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".png")) : [];
	if (found.length === 0) {
		throw new Error(`${label}: the harness saved no frames`);
	}
	if (reported !== found.length) {
		throw new Error(`${label}: the harness reported ${reported ?? "no"} frames and saved ${found.length}`);
	}
	const names = new Set(found);
	let size = "";
	for (let index = 0; index < found.length; index += 1) {
		const name = frameName(index);
		if (!names.has(name)) {
			throw new Error(`${label}: frame ${name} is missing`);
		}
		const frame = path.join(dir, name);
		// biome-ignore lint/performance/noAwaitInLoops: one frame at a time, a journey's frames do not all fit in memory
		if ((await isStillOrBlank([frame])) === "blank") {
			throw new Error(`${label}: frame ${name} is blank`);
		}
		size ||= pngSize(frame);
		if (pngSize(frame) !== size) {
			throw new Error(`${label}: frame ${name} is ${pngSize(frame)}, the first is ${size}`);
		}
	}
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const result = programs("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-framerate",
		String(fps),
		"-i",
		path.join(dir, "%06d.png"),
		// Lossless, and converted to BT.709 here so that the colours stay as drawn.
		"-vf",
		"scale=out_color_matrix=bt709:out_range=tv,format=yuv444p",
		"-c:v",
		"libx264",
		"-qp",
		"0",
		"-colorspace",
		"bt709",
		"-color_primaries",
		"bt709",
		"-color_trc",
		"iec61966-2-1",
		file,
	]);
	if (result.error !== undefined || result.status !== 0) {
		throw new Error(`${label}: ffmpeg failed: ${(result.error ?? result.stderr).slice(-400)}`);
	}
	return { file, seconds: found.length / fps, startSeconds: 0 };
};
