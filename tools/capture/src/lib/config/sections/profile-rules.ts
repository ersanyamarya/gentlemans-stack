import { BUILT_IN_PROFILES } from "../constants.ts";
import type { Context } from "../context.ts";
import type { ProfileConfig } from "../types.ts";

type Preset = (typeof BUILT_IN_PROFILES)[string];
type Breach = { key: string; rule: string; value: unknown };

/** SPEC 3.9: the frame sizes an App Store profile may use, by preset. */
const STORE_SIZES: Readonly<Record<string, readonly string[]>> = {
	"app-store-iphone": ["886x1920", "1920x886"],
	"app-store-mac": ["1920x1080"],
};

/** The names a profile may be given or extend: the presets, then the project's own profiles. */
export const profileNames = (profiles: Readonly<Record<string, ProfileConfig>>): string[] => [
	...Object.keys(BUILT_IN_PROFILES),
	...Object.keys(profiles),
];

/** E-unknown for an `extends` that names nothing. */
export const checkProfileReferences = (ctx: Context, profiles: Readonly<Record<string, ProfileConfig>>): void => {
	const names = profileNames(profiles);
	for (const [name, profile] of Object.entries(profiles)) {
		if (!names.includes(profile.extends)) {
			ctx.add(`profiles.${name}.extends`, `"${profile.extends}" is not in profiles; use ${names.join(", ")}`);
		}
	}
};

/** The chain of names from `name` when it comes back to itself, or undefined when it does not. */
const findCycle = (name: string, profiles: Readonly<Record<string, ProfileConfig>>): string[] | undefined => {
	const chain: string[] = [];
	let current: string | undefined = name;
	while (current !== undefined && Object.hasOwn(profiles, current)) {
		const start = chain.indexOf(current);
		if (start >= 0) {
			return [...chain.slice(start), current];
		}
		chain.push(current);
		current = profiles[current]?.extends;
	}
	return undefined;
};

/** `extends itself through a -> b -> a` for every profile that is part of a loop. */
export const checkProfileLoops = (ctx: Context, profiles: Readonly<Record<string, ProfileConfig>>): void => {
	for (const name of Object.keys(profiles)) {
		const cycle = findCycle(name, profiles);
		if (cycle !== undefined) {
			ctx.add(`profiles.${name}.extends`, `extends itself through ${cycle.join(" -> ")}`);
		}
	}
};

/** The first `app-store-` preset that the profile's `extends` chain reaches, or undefined when there is none. */
export const storePresetOf = (profile: ProfileConfig, profiles: Readonly<Record<string, ProfileConfig>>): string | undefined => {
	const seen = new Set<string>();
	let current: string | undefined = profile.extends;
	while (current !== undefined && !seen.has(current)) {
		if (current.startsWith("app-store-")) {
			return current;
		}
		seen.add(current);
		current = profiles[current]?.extends;
	}
	return undefined;
};

/** The whole chain merged, root first, so the nearest value wins. Undefined when a name is unknown. */
export const resolvedProfile = (name: string, profiles: Readonly<Record<string, ProfileConfig>>): ProfileConfig | undefined => {
	const chain: Partial<ProfileConfig>[] = [];
	const seen = new Set<string>();
	let current: string | undefined = name;
	while (current !== undefined && !seen.has(current)) {
		seen.add(current);
		if (Object.hasOwn(BUILT_IN_PROFILES, current)) {
			chain.push(BUILT_IN_PROFILES[current] as Partial<ProfileConfig>);
			break;
		}
		const profile: ProfileConfig | undefined = profiles[current];
		if (profile === undefined) {
			return undefined;
		}
		chain.push(profile);
		current = profile.extends;
	}
	return Object.assign({}, ...chain.reverse()) as ProfileConfig;
};

const above = (value: number | undefined, limit: number | undefined): boolean =>
	value !== undefined && limit !== undefined && value > limit;
const below = (value: number | undefined, limit: number | undefined): boolean =>
	value !== undefined && limit !== undefined && value < limit;
const differs = <T>(value: T | undefined, limit: T | undefined): boolean =>
	value !== undefined && limit !== undefined && value !== limit;

/** Size first, then each limit the preset sets. Only the values the profile sets itself are checked. */
const breachesOf = (profile: ProfileConfig, effective: ProfileConfig, preset: string, limits: Preset | undefined): Breach[] => {
	const breaches: Breach[] = [];
	const sizes = STORE_SIZES[preset] ?? [];
	if (sizes.length > 0 && !sizes.includes(`${effective.width}x${effective.height}`)) {
		const useHeight = profile.width === undefined;
		breaches.push({
			key: useHeight ? "height" : "width",
			rule: `size must be ${sizes.join(" or ")}`,
			value: useHeight ? profile.height : profile.width,
		});
	}
	const plain: [boolean, Breach][] = [
		[
			profile.format !== undefined && profile.format !== "mp4",
			{ key: "format", rule: "format must be mp4", value: profile.format },
		],
		[profile.fit !== undefined && profile.fit !== "cover", { key: "fit", rule: "fit must be cover", value: profile.fit }],
		[above(profile.fps, limits?.fps), { key: "fps", rule: `fps must not be more than ${limits?.fps}`, value: profile.fps }],
		[
			above(profile.maxSeconds, limits?.maxSeconds),
			{ key: "maxSeconds", rule: `maxSeconds must not be more than ${limits?.maxSeconds}`, value: profile.maxSeconds },
		],
		[
			above(profile.maxMegabytes, limits?.maxMegabytes),
			{ key: "maxMegabytes", rule: `maxMegabytes must not be more than ${limits?.maxMegabytes}`, value: profile.maxMegabytes },
		],
		[
			below(profile.minSeconds, limits?.minSeconds),
			{ key: "minSeconds", rule: `minSeconds must not be less than ${limits?.minSeconds}`, value: profile.minSeconds },
		],
		[
			differs(profile.quality, limits?.quality),
			{ key: "quality", rule: `quality must be ${limits?.quality}`, value: profile.quality },
		],
		[differs(profile.audio, limits?.audio), { key: "audio", rule: `audio must be ${limits?.audio}`, value: profile.audio }],
		[
			differs(profile.poster, limits?.poster),
			{ key: "poster", rule: `poster must be ${String(limits?.poster)}`, value: profile.poster },
		],
	];
	for (const [broken, breach] of plain) {
		if (broken) {
			breaches.push(breach);
		}
	}
	return breaches;
};

/**
 * SPEC 3.9: a profile whose chain reaches an `app-store-` preset may change only the allowed things. The check uses the
 * values the profile sets itself, so an inherited value is never reported.
 */
export const checkStoreProfiles = (ctx: Context, profiles: Readonly<Record<string, ProfileConfig>>): void => {
	for (const [name, profile] of Object.entries(profiles)) {
		const preset = storePresetOf(profile, profiles);
		const effective = resolvedProfile(name, profiles);
		if (preset === undefined || effective === undefined) {
			continue;
		}
		for (const breach of breachesOf(profile, effective, preset, BUILT_IN_PROFILES[preset])) {
			ctx.add(
				`profiles.${name}.${breach.key}`,
				`${breach.key} ${String(breach.value)} breaks the App Store preview rules: ${breach.rule}`
			);
		}
	}
};
