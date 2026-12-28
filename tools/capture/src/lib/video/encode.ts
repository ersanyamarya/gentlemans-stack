import fs from "node:fs";
import path from "node:path";
import type { ProgramRunner } from "../devices/program.ts";
import type { Size, VideoProfile } from "./profiles.ts";
import { outputSeconds, outputSize } from "./profiles.ts";

/** A recording and the part of it that is the journey. */
export type Recording = {
	file: string;
	/** The journey's length. A recorder that adds no frames while nothing moves has its last frame repeated. */
	seconds: number;
	startSeconds: number;
};

export type EncodedVideo = {
	audioCodec: null | string;
	bytes: number;
	durationSeconds: number;
	file: string;
	fps: number;
	height: number;
	poster: null | string;
	videoCodec: string;
	width: number;
};

type Probe = {
	format?: { duration?: string };
	streams?: {
		avg_frame_rate?: string;
		channels?: number;
		codec_name?: string;
		codec_type?: string;
		height?: number;
		pix_fmt?: string;
		width?: number;
	}[];
};

const run = (programs: ProgramRunner, clip: string, command: string, args: readonly string[]): string => {
	const result = programs(command, args);
	if (result.error !== undefined || result.status !== 0) {
		throw new Error(`${clip}: ${command} failed: ${(result.error ?? result.stderr).slice(-400)}`);
	}
	return result.stdout;
};

const probe = (programs: ProgramRunner, clip: string, file: string): Probe =>
	JSON.parse(run(programs, clip, "ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file])) as Probe;

const videoStream = (found: Probe): NonNullable<Probe["streams"]>[number] | undefined =>
	found.streams?.find((stream) => stream.codec_type === "video");

export const sourceSize = (programs: ProgramRunner, clip: string, file: string): Size => {
	const stream = videoStream(probe(programs, clip, file));
	if (stream?.width === undefined || stream.height === undefined) {
		throw new Error(`${clip}: the recording has no picture`);
	}
	return { height: stream.height, width: stream.width };
};

const scaleFilter = (profile: VideoProfile, size: Size): string => {
	const box = `${size.width}:${size.height}`;
	if (profile.width === undefined || profile.height === undefined) {
		return `scale=${box}`;
	}
	return profile.fit === "cover"
		? `scale=${box}:force_original_aspect_ratio=increase,crop=${box}`
		: `scale=${box}:force_original_aspect_ratio=decrease,pad=${box}:(ow-iw)/2:(oh-ih)/2`;
};

/** SPEC 3.9, "Rules when encoding". The App Store arguments are the ones MQTIZER's record-ios.ts uses. */
export const encodeArgs = (profile: VideoProfile, size: Size, recording: Recording, seconds: number, file: string): string[] => {
	const frames = [
		`fps=${profile.fps}`,
		`tpad=stop_mode=clone:stop_duration=${seconds.toFixed(3)}`,
		`trim=start=${recording.startSeconds.toFixed(3)}:duration=${seconds.toFixed(3)}`,
		"setpts=PTS-STARTPTS",
		scaleFilter(profile, size),
		"setsar=1",
	].join(",");
	const input = ["-v", "error", "-y", "-i", recording.file];
	if (profile.format === "gif") {
		return [...input, "-vf", `${frames},split[a][b];[a]palettegen[p];[b][p]paletteuse`, "-loop", "0", file];
	}
	const silent = profile.audio === "silent";
	return [
		...input,
		...(silent ? ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"] : []),
		"-vf",
		frames,
		"-c:v",
		"libx264",
		"-profile:v",
		"high",
		...(profile.store ? ["-level", "4.0"] : []),
		"-pix_fmt",
		"yuv420p",
		"-crf",
		String(profile.quality),
		"-preset",
		"slow",
		...(silent ? ["-c:a", "aac", "-b:a", "256k", "-shortest"] : ["-an"]),
		"-t",
		seconds.toFixed(3),
		"-movflags",
		"+faststart",
		file,
	];
};

const rate = (value: string | undefined): number => {
	const [frames, per] = (value ?? "").split("/").map(Number);
	return frames !== undefined && per !== undefined && per > 0 ? frames / per : 0;
};

/** SPEC 7.3, "Result (ffprobe)" and "File size". */
const checkResult = (found: Probe, profile: VideoProfile, size: Size, seconds: number, bytes: number, clip: string): void => {
	const video = videoStream(found);
	const audio = found.streams?.find((stream) => stream.codec_type === "audio");
	const must = (property: string, value: unknown, wanted: unknown, ok = value === wanted): void => {
		if (!ok) {
			throw new Error(`${clip}: ${property} is ${String(value)}, expected ${String(wanted)}`);
		}
	};
	const fps = rate(video?.avg_frame_rate);
	const duration = Number(found.format?.duration);
	const gif = profile.format === "gif";
	must("width", video?.width, size.width);
	must("height", video?.height, size.height);
	must("fps", fps, profile.fps, Math.abs(fps - profile.fps) <= (gif ? 0.5 : 0.01));
	must("length", duration, seconds.toFixed(1), Math.abs(duration - seconds) <= 0.1);
	must("codec", video?.codec_name, gif ? "gif" : "h264");
	if (!gif) {
		must("pixel format", video?.pix_fmt, "yuv420p");
	}
	must("audio codec", audio?.codec_name ?? "none", profile.audio === "silent" ? "aac" : "none");
	if (audio !== undefined) {
		must("audio channels", audio.channels, 2);
	}
	if (bytes > profile.maxMegabytes * 1_000_000) {
		throw new Error(`${clip}: is ${(bytes / 1_000_000).toFixed(1)} MB, at most ${profile.maxMegabytes} MB`);
	}
};

export type EncodeOptions = {
	/** `<journey>/<profile>`, for messages. */
	clip: string;
	log?: (message: string) => void;
	/** The folder of this journey's videos. */
	outDir: string;
	profile: VideoProfile;
	programs: ProgramRunner;
	recording: Recording;
};

/** Makes one video, its poster if the profile has one, and checks what came out. */
export const encodeVideo = (options: EncodeOptions): EncodedVideo => {
	const { clip, outDir, profile, programs, recording } = options;
	const size = outputSize(profile, sourceSize(programs, clip, recording.file), clip);
	const seconds = outputSeconds(profile, recording.seconds, clip);
	if (seconds < recording.seconds) {
		options.log?.(`${clip}: cut from ${recording.seconds.toFixed(1)} s to ${seconds} s`);
	}
	fs.mkdirSync(outDir, { recursive: true });
	const file = path.join(outDir, `${profile.name}.${profile.format}`);
	run(programs, clip, "ffmpeg", encodeArgs(profile, size, recording, seconds, file));

	const found = probe(programs, clip, file);
	const bytes = fs.statSync(file).size;
	checkResult(found, profile, size, seconds, bytes, clip);

	const poster = profile.poster ? path.join(outDir, `${profile.name}.jpg`) : null;
	if (poster !== null) {
		run(programs, clip, "ffmpeg", ["-v", "error", "-y", "-i", file, "-frames:v", "1", "-q:v", "3", poster]);
	}
	return {
		audioCodec: profile.audio === "silent" && profile.format !== "gif" ? "aac" : null,
		bytes,
		durationSeconds: Number(Number(found.format?.duration).toFixed(2)),
		file,
		fps: profile.fps,
		height: size.height,
		poster,
		videoCodec: profile.format === "gif" ? "gif" : "h264",
		width: size.width,
	};
};
