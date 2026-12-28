import { resolvedProfile, storePresetOf } from "../config/sections/profile-rules.ts";
import type { ProfileConfig, VideoFormat } from "../config/types.ts";

export type VideoProfile = {
	audio: "none" | "silent";
	fit: "contain" | "cover";
	format: VideoFormat;
	fps: number;
	height?: number;
	maxMegabytes: number;
	maxSeconds: number;
	minSeconds: number;
	name: string;
	poster: boolean;
	quality: number;
	/** An App Store preview: too long is an error, never a cut. */
	store: boolean;
	width?: number;
};

export type Size = { height: number; width: number };

/** SPEC 3.9: `cover` may crop at most this share of the width or height. */
const MAX_CROP = 0.05;

/** A preset or a project profile with everything its `extends` chain sets. */
export const videoProfile = (name: string, profiles: Readonly<Record<string, ProfileConfig>>): VideoProfile => {
	const found = resolvedProfile(name, profiles);
	if (found === undefined) {
		throw new Error(`unknown profile "${name}"`);
	}
	const profile = profiles[name];
	return {
		...found,
		audio: found.audio ?? "none",
		fit: found.fit ?? "cover",
		format: found.format ?? "mp4",
		fps: found.fps ?? 30,
		maxMegabytes: found.maxMegabytes ?? 500,
		maxSeconds: found.maxSeconds ?? 600,
		minSeconds: found.minSeconds ?? 0,
		name,
		poster: found.poster ?? false,
		quality: found.quality ?? 23,
		store: name.startsWith("app-store-") || (profile !== undefined && storePresetOf(profile, profiles) !== undefined),
	};
};

const even = (value: number): number => Math.round(value / 2) * 2;

/** The size of the video made from a source, or an error when the source does not fit the profile. */
export const outputSize = (profile: VideoProfile, source: Size, clip: string): Size => {
	const { height, width } = profile;
	if (width !== undefined && height !== undefined) {
		if (source.width < width || source.height < height) {
			throw new Error(`${clip}: the source is ${source.width}x${source.height}, smaller than ${width}x${height}`);
		}
		if (profile.fit === "cover") {
			const scale = Math.max(width / source.width, height / source.height);
			const lost = Math.max(1 - width / (source.width * scale), 1 - height / (source.height * scale));
			if (lost > MAX_CROP) {
				const percent = (lost * 100).toFixed(1);
				throw new Error(
					`${clip}: ${source.width}x${source.height} loses ${percent} % when cropped to ${width}x${height}; use a device closer to that shape, or fit: contain`
				);
			}
		}
		return { height, width };
	}
	// One side or none: keep the shape and never enlarge.
	const scale = Math.min(1, width === undefined ? 1 : width / source.width, height === undefined ? 1 : height / source.height);
	return { height: even(source.height * scale), width: even(source.width * scale) };
};

/** How long the video is, or an error when the recording is too short, or too long for the App Store. */
export const outputSeconds = (profile: VideoProfile, seconds: number, clip: string): number => {
	const tooLong = seconds > profile.maxSeconds;
	if (seconds < profile.minSeconds || (tooLong && profile.store)) {
		throw new Error(
			`${clip}: is ${seconds.toFixed(1)} s, must be ${profile.minSeconds} to ${profile.maxSeconds} s; change the waits in the journey`
		);
	}
	return tooLong ? profile.maxSeconds : seconds;
};
