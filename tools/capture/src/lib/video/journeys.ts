import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { VideoRecord } from "../checks.ts";
import { isStillOrBlank } from "../checks.ts";
import type { CaptureConfig, DeviceConfig, JourneyConfig, JourneyOutput, Theme } from "../config/index.ts";
import { THEMES } from "../config/index.ts";
import type { ProgramRunner } from "../devices/program.ts";
import type { Recording } from "./encode.ts";
import { encodeVideo } from "./encode.ts";
import { videoProfile } from "./profiles.ts";

/** One recording: a journey on one device in one theme, and every video made from it. */
export type JourneyJobPlan = {
	device: string;
	deviceConfig: DeviceConfig;
	journey: JourneyConfig;
	name: string;
	outputs: JourneyOutput[];
	theme: Theme;
};

export type JourneyRecording = { job: JourneyJobPlan; recording: Recording };

type Filters = { devices?: readonly string[]; only?: readonly string[]; themes?: readonly Theme[] };

const passes = (filter: readonly string[] | undefined, value: string): boolean =>
	filter === undefined || filter.length === 0 || filter.includes(value);

/** The recordings the filters select, light themes first. */
export const planJourneyJobs = (
	journeys: readonly JourneyConfig[],
	devices: Record<string, DeviceConfig>,
	filters: Filters
): JourneyJobPlan[] => {
	const jobs = new Map<string, JourneyJobPlan>();
	for (const theme of THEMES) {
		for (const journey of journeys.filter((candidate) => passes(filters.only, candidate.name))) {
			for (const output of journey.outputs.filter((candidate) => candidate.theme === theme)) {
				const deviceConfig = devices[output.device];
				if (deviceConfig === undefined || !passes(filters.devices, output.device) || !passes(filters.themes, theme)) {
					continue;
				}
				const key = `${theme}/${journey.name}/${output.device}`;
				const job = jobs.get(key) ?? {
					device: output.device,
					deviceConfig,
					journey,
					name: journey.name,
					outputs: [],
					theme,
				};
				job.outputs.push(output);
				jobs.set(key, job);
			}
		}
	}
	return [...jobs.values()];
};

/** The first, one each second and the last frame of a video, as PNG files. */
const sampleFrames = (programs: ProgramRunner, video: string, dir: string): string[] => {
	fs.mkdirSync(dir, { recursive: true });
	const take = (args: readonly string[]): void => {
		const result = programs("ffmpeg", ["-v", "error", "-y", ...args]);
		if (result.error !== undefined || result.status !== 0) {
			throw new Error(`ffmpeg failed: ${(result.error ?? result.stderr).slice(-400)}`);
		}
	};
	take(["-i", video, "-vf", "fps=1", path.join(dir, "%04d.png")]);
	take(["-sseof", "-0.2", "-i", video, "-frames:v", "1", "-update", "1", path.join(dir, "last.png")]);
	return fs
		.readdirSync(dir)
		.sort()
		.map((file) => path.join(dir, file));
};

export type MakeVideosOptions = {
	config: CaptureConfig;
	log?: (message: string) => void;
	programs: ProgramRunner;
	recordings: readonly JourneyRecording[];
	/** A folder for the sampled frames. */
	sampleDir: string;
	videosDir: string;
};

export type MadeVideos = { failures: string[]; records: VideoRecord[] };

/** One output of a recording: encoded, looked at and described for index.json. */
const makeVideo = async (options: MakeVideosOptions, made: JourneyRecording, output: JourneyOutput): Promise<VideoRecord> => {
	const { job, recording } = made;
	const clip = `${job.name}/${output.profile}`;
	const video = encodeVideo({
		clip,
		...(options.log === undefined ? {} : { log: options.log }),
		outDir: path.join(options.videosDir, job.name),
		profile: videoProfile(output.profile, options.config.profiles),
		programs: options.programs,
		recording,
	});
	const frames = sampleFrames(options.programs, video.file, path.join(options.sampleDir, job.name, output.profile));
	const problem = await isStillOrBlank(frames);
	if (problem !== undefined) {
		const found = problem === "still" ? "nothing moves in the video" : "blank in the video";
		throw new Error(`${job.device}/${job.theme}/${job.name}: ${found}`);
	}
	const relative = (file: string): string => `../videos/${job.name}/${path.basename(file)}`;
	return {
		...video,
		device: job.device,
		file: relative(video.file),
		journey: job.name,
		kind: job.deviceConfig.kind,
		madeAt: new Date().toISOString(),
		poster: video.poster === null ? null : relative(video.poster),
		profile: output.profile,
		sha256: crypto.createHash("sha256").update(fs.readFileSync(video.file)).digest("hex"),
		theme: job.theme,
	};
};

/** Every output of every recording, checked. One failure does not stop the others, so all of them are listed. */
export const makeVideos = async (options: MakeVideosOptions): Promise<MadeVideos> => {
	const failures: string[] = [];
	const records: VideoRecord[] = [];
	for (const made of options.recordings) {
		for (const output of made.job.outputs) {
			try {
				// biome-ignore lint/performance/noAwaitInLoops: one video at a time, ffmpeg already uses every core
				records.push(await makeVideo(options, made, output));
			} catch (error) {
				failures.push(error instanceof Error ? error.message : String(error));
			}
		}
	}
	return { failures, records };
};
