import { BUILT_IN_PROFILES, FORMATS, NAME_PATTERN, PROFILE_KEYS } from "../constants.ts";
import type { Context } from "../context.ts";
import { enumMessage, isRecord, joinPath, nameMessage, typeMessage } from "../messages.ts";
import type { ProfileConfig } from "../types.ts";
import { checkProfileLoops, checkProfileReferences, checkStoreProfiles } from "./profile-rules.ts";

type Fields = Partial<ProfileConfig>;

const DIMENSION = { even: true, max: 7680, min: 2 };
const FPS = { max: 60, min: 1 };
const SECONDS = { max: 600, min: 0 };
const QUALITY = { max: 51, min: 0 };
const MEGABYTES = { max: 10_000, min: 1 };

const readChoice = <T extends string>(ctx: Context, value: unknown, pathText: string, choices: readonly T[]): T | undefined => {
	if (!(choices as readonly unknown[]).includes(value)) {
		ctx.add(pathText, enumMessage(choices, value));
		return undefined;
	}
	return value as T;
};

/** Sets `profile[key]` when the value is given. Returns false when it is given but not valid. */
const setOptional = <K extends keyof Fields>(
	profile: Fields,
	key: K,
	value: unknown,
	read: (value: unknown) => Fields[K]
): boolean => {
	if (value === undefined) {
		return true;
	}
	const parsed = read(value);
	if (parsed === undefined) {
		return false;
	}
	profile[key] = parsed;
	return true;
};

/** Every field of one profile except its cross-field rules; each problem is reported, not just the first. */
const readFields = (ctx: Context, raw: Record<string, unknown>, profile: Fields, profilePath: string): boolean => {
	const at = (key: string): string => joinPath(profilePath, key);
	const { read } = ctx;
	const results = [
		setOptional(profile, "format", raw.format, (value) => readChoice(ctx, value, at("format"), FORMATS)),
		setOptional(profile, "width", raw.width, (value) => read.readWhole(value, at("width"), DIMENSION)),
		setOptional(profile, "height", raw.height, (value) => read.readWhole(value, at("height"), DIMENSION)),
		setOptional(profile, "fit", raw.fit, (value) => readChoice(ctx, value, at("fit"), ["cover", "contain"])),
		setOptional(profile, "fps", raw.fps, (value) => read.readWhole(value, at("fps"), FPS)),
		setOptional(profile, "minSeconds", raw.minSeconds, (value) => read.readNumber(value, at("minSeconds"), SECONDS)),
		setOptional(profile, "maxSeconds", raw.maxSeconds, (value) => read.readNumber(value, at("maxSeconds"), SECONDS)),
		setOptional(profile, "quality", raw.quality, (value) => read.readWhole(value, at("quality"), QUALITY)),
		setOptional(profile, "audio", raw.audio, (value) => readChoice(ctx, value, at("audio"), ["none", "silent"])),
		setOptional(profile, "poster", raw.poster, (value) => read.readBoolean(value, at("poster"))),
		setOptional(profile, "maxMegabytes", raw.maxMegabytes, (value) => read.readWhole(value, at("maxMegabytes"), MEGABYTES)),
	];
	return results.every(Boolean);
};

/** Rules that need two fields of the same profile, or a `gif` profile. */
const checkProfileRules = (ctx: Context, raw: Record<string, unknown>, profile: Fields, profilePath: string): boolean => {
	let ok = true;
	if (profile.minSeconds !== undefined && profile.maxSeconds !== undefined && profile.minSeconds > profile.maxSeconds) {
		ctx.add(joinPath(profilePath, "minSeconds"), "minSeconds must not be more than maxSeconds");
		ok = false;
	}
	if (profile.format === "gif") {
		if (raw.quality !== undefined) {
			ctx.add(joinPath(profilePath, "quality"), "only for format mp4");
			ok = false;
		}
		if (raw.audio !== undefined && raw.audio !== "none") {
			ctx.add(joinPath(profilePath, "audio"), "only for format mp4");
			ok = false;
		}
	}
	return ok;
};

/** SPEC 3.9: one `profiles` entry. Returns undefined when a field is not valid. */
const parseProfile = (ctx: Context, name: string, raw: Record<string, unknown>): ProfileConfig | undefined => {
	const profilePath = `profiles.${name}`;
	ctx.read.checkAllowedKeys(raw, profilePath, PROFILE_KEYS);
	const extendsValue = ctx.read.readString(raw.extends, joinPath(profilePath, "extends"), { required: true });
	if (extendsValue === undefined) {
		// Still read the fields, so every problem in the file is listed.
		readFields(ctx, raw, {}, profilePath);
		return undefined;
	}
	const profile: Fields = { extends: extendsValue };
	const fieldsOk = readFields(ctx, raw, profile, profilePath);
	const rulesOk = checkProfileRules(ctx, raw, profile, profilePath);
	return fieldsOk && rulesOk ? (profile as ProfileConfig) : undefined;
};

/** SPEC 3.9: `profiles`, a map of names to profiles that extend a preset or another profile. */
export const validateProfiles = (ctx: Context, raw: unknown): Record<string, ProfileConfig> => {
	const profiles: Record<string, ProfileConfig> = {};
	if (raw === undefined) {
		return profiles;
	}
	if (!isRecord(raw)) {
		ctx.add("profiles", typeMessage("a map", raw));
		return profiles;
	}
	for (const [name, rawProfile] of Object.entries(raw)) {
		const profilePath = `profiles.${name}`;
		if (!NAME_PATTERN.test(name)) {
			ctx.add(profilePath, nameMessage(name));
		}
		if (Object.hasOwn(BUILT_IN_PROFILES, name)) {
			ctx.add(profilePath, `"${name}" is a built-in profile; choose another name`);
		}
		if (!isRecord(rawProfile)) {
			ctx.add(profilePath, typeMessage("a map", rawProfile));
			continue;
		}
		const profile = parseProfile(ctx, name, rawProfile);
		if (profile !== undefined) {
			profiles[name] = profile;
		}
	}
	checkProfileReferences(ctx, profiles);
	checkProfileLoops(ctx, profiles);
	checkStoreProfiles(ctx, profiles);
	return profiles;
};
