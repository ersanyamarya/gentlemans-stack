import { TIMEOUT_KEYS } from "../constants.ts";
import type { Context } from "../context.ts";
import { isRecord, typeMessage } from "../messages.ts";
import type { TimeoutsConfig } from "../types.ts";

/** SPEC 3.4: whole milliseconds from 1000 to 7200000. The startup default depends on the driver. */
export const validateTimeouts = (ctx: Context, raw: unknown): TimeoutsConfig => {
	const slow = ctx.driver === "playwright" || ctx.driver === "vhs";
	const timeouts: TimeoutsConfig = {
		overall: 1_800_000,
		ready: 30_000,
		shot: 10_000,
		startup: slow ? 60_000 : 600_000,
		step: 10_000,
	};
	if (raw === undefined) {
		return timeouts;
	}
	if (!isRecord(raw)) {
		ctx.add("timeouts", typeMessage("a map", raw));
		return timeouts;
	}
	ctx.read.checkAllowedKeys(raw, "timeouts", TIMEOUT_KEYS);
	for (const key of TIMEOUT_KEYS) {
		if (raw[key] === undefined) {
			continue;
		}
		const value = ctx.read.readWhole(raw[key], `timeouts.${key}`, { max: 7_200_000, min: 1000 });
		if (value !== undefined) {
			timeouts[key as keyof TimeoutsConfig] = value;
		}
	}
	return timeouts;
};
