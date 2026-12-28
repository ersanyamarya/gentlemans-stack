import fs from "node:fs";
import path from "node:path";
import type { DeviceKind, ScrollValue, Step, Target, TimeoutsConfig } from "./config/index.ts";

/** Protocol version 1. */
export const PROTOCOL_VERSION = 1 as const;

export type PlanStep =
	| { do: string }
	| { open: string }
	| { popup: { dock?: "side"; page: string; size?: [number, number] } }
	| { press: string }
	| { scroll: ScrollValue }
	| { tap: Target }
	| { type: { into?: Target; text: string } }
	| { wait: number }
	| { waitFor: Target & { timeoutMs: number } };

export type ShotJob = {
	file: string;
	id: string;
	name: string;
	open: string;
	settleMs: number;
	steps: PlanStep[];
	theme: "light" | "dark";
	type: "shot";
	waitMs: number;
};

export type JourneyJob = {
	framesDir?: string;
	id: string;
	name: string;
	open: string;
	settleMs: number;
	steps: PlanStep[];
	theme: "light" | "dark";
	type: "journey";
};

export type PlanJob = JourneyJob | ShotJob;

export type CapturePlan = {
	app: string;
	device: { kind: DeviceKind; name: string; scale?: number; size?: [number, number] };
	film: { by: "harness" | "host"; fps: 30; leadMs: number; tailMs: number };
	holdMs: number;
	jobs: PlanJob[];
	outDir: string;
	protocol: typeof PROTOCOL_VERSION;
	run: string;
	shotBy: "harness" | "host";
	stateDir: string | null;
	timeouts: TimeoutsConfig;
};

export type ProtocolEvent =
	| { job: string; run: string; type: "shot" }
	| { job: string; run: string; type: "journey-start"; windowId?: number }
	| { frames?: number; job: string; run: string; type: "journey-end" }
	| { code: string; job?: string; message: string; run: string; step?: number; type: "error" }
	| { jobs: number; run: string; type: "done" };

export type ProtocolLine =
	| { event: ProtocolEvent; kind: "event" }
	| { kind: "ignore" }
	| { kind: "invalid-event"; reason: string; type: string }
	| { line: string; kind: "invalid-json" };

const EVENT_TYPES = ["shot", "journey-start", "journey-end", "error", "done"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);

const describeType = (value: unknown): string => {
	if (Array.isArray(value)) {
		return "a list";
	}
	if (value === null) {
		return "null";
	}
	return typeof value === "string" ? "a string" : typeof value;
};

const invalidEvent = (type: string, reason: string): ProtocolLine => ({
	kind: "invalid-event",
	reason,
	type,
});

/**
 * Read one output line: anything before `CAPTURE ` is ignored, the JSON object runs to the end of the line.
 * `run` selects this run's events; a line carrying another run's id is ignored.
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: each event type checks its own fields in one place, which keeps the rules together
export const parseProtocolLine = (line: string, run: string): ProtocolLine => {
	const marker = "CAPTURE {";
	const index = line.indexOf(marker);
	if (index < 0) {
		return { kind: "ignore" };
	}
	const jsonText = line.slice(index + "CAPTURE ".length).trimEnd();
	let raw: unknown;
	try {
		raw = JSON.parse(jsonText);
	} catch {
		return { kind: "invalid-json", line };
	}
	if (!isRecord(raw)) {
		return invalidEvent("?", `must be a map, got ${describeType(raw)}`);
	}
	const type = typeof raw.type === "string" ? raw.type : "?";
	if (typeof raw.run === "string" && raw.run !== run) {
		return { kind: "ignore" };
	}
	if (raw.run === undefined) {
		return invalidEvent(type, '"run" is required');
	}
	if (typeof raw.run !== "string") {
		return invalidEvent(type, `"run" must be a string, got ${describeType(raw.run)}`);
	}
	if (raw.type === undefined) {
		return invalidEvent(type, '"type" is required');
	}
	if (typeof raw.type !== "string") {
		return invalidEvent(type, `"type" must be a string, got ${describeType(raw.type)}`);
	}
	const eventType = raw.type as (typeof EVENT_TYPES)[number];
	if (!EVENT_TYPES.includes(eventType)) {
		return invalidEvent(raw.type, `unknown event type "${raw.type}"`);
	}
	const requireString = (key: string): string | ProtocolLine => {
		const value = raw[key];
		if (value === undefined) {
			return invalidEvent(raw.type as string, `"${key}" is required`);
		}
		if (typeof value !== "string") {
			return invalidEvent(raw.type as string, `"${key}" must be a string, got ${describeType(value)}`);
		}
		return value;
	};

	if (eventType === "done") {
		if (raw.jobs === undefined) {
			return invalidEvent("done", '"jobs" is required');
		}
		if (!isWhole(raw.jobs) || raw.jobs < 0) {
			return invalidEvent("done", `"jobs" must be a whole number of 0 or more, got ${String(raw.jobs)}`);
		}
		return { event: { jobs: raw.jobs, run, type: "done" }, kind: "event" };
	}

	if (eventType === "error") {
		const { code } = raw;
		if (code === undefined) {
			return invalidEvent("error", '"code" is required');
		}
		if (typeof code !== "string") {
			return invalidEvent("error", `"code" must be a string, got ${describeType(code)}`);
		}
		const { message } = raw;
		if (message === undefined) {
			return invalidEvent("error", '"message" is required');
		}
		if (typeof message !== "string") {
			return invalidEvent("error", `"message" must be a string, got ${describeType(message)}`);
		}
		if (raw.job !== undefined && typeof raw.job !== "string") {
			return invalidEvent("error", `"job" must be a string, got ${describeType(raw.job)}`);
		}
		if (raw.step !== undefined && (!isWhole(raw.step) || raw.step < -1)) {
			return invalidEvent("error", `"step" must be a whole number of -1 or more, got ${String(raw.step)}`);
		}
		return {
			event: {
				code,
				...(raw.job === undefined ? {} : { job: raw.job }),
				message,
				run,
				...(raw.step === undefined ? {} : { step: raw.step }),
				type: "error",
			},
			kind: "event",
		};
	}

	const job = requireString("job");
	if (typeof job !== "string") {
		return job;
	}
	if (eventType === "journey-start") {
		if (raw.windowId !== undefined && (!isWhole(raw.windowId) || raw.windowId < 0)) {
			return invalidEvent("journey-start", `"windowId" must be a whole number, got ${String(raw.windowId)}`);
		}
		return {
			event: {
				job,
				run,
				type: "journey-start",
				...(raw.windowId === undefined ? {} : { windowId: raw.windowId }),
			},
			kind: "event",
		};
	}
	if (eventType === "journey-end") {
		if (raw.frames !== undefined && (!isWhole(raw.frames) || raw.frames < 0)) {
			return invalidEvent("journey-end", `"frames" must be a whole number of 0 or more, got ${String(raw.frames)}`);
		}
		return {
			event: {
				...(raw.frames === undefined ? {} : { frames: raw.frames }),
				job,
				run,
				type: "journey-end",
			},
			kind: "event",
		};
	}
	return { event: { job, run, type: "shot" }, kind: "event" };
};

/** Write the plan for a harness driver, readable only by the user. */
export const writePlan = (plan: CapturePlan, file: string): void => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, JSON.stringify(plan), { encoding: "utf8", mode: 0o600 });
	fs.chmodSync(file, 0o600);
};

/** A step normalized for the plan: `type` always has a `text` field, `waitFor` always has `timeoutMs`. */
export const planStep = (step: Step, defaultStepTimeoutMs: number): PlanStep => {
	if ("type" in step) {
		const value = step.type;
		return { type: typeof value === "string" ? { text: value } : value };
	}
	if ("waitFor" in step) {
		const { timeoutMs, ...target } = step.waitFor;
		return { waitFor: { ...target, timeoutMs: timeoutMs ?? defaultStepTimeoutMs } };
	}
	return step;
};
