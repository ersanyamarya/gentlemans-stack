/**
 * Turns one job into a Maestro flow (SPEC 5.2). Pure: every command carries a `label` of `<step>:<phase>`, so a
 * failure in Maestro's report says which step of the job broke, and why.
 */
import type { Target } from "../config/index.ts";
import type { JourneyJob, PlanStep, ShotJob } from "../protocol.ts";

export const FLOW_NAME = "flow";
export const SHOT_NAME = "shot";
/** The script every `wait` and the start and end of filming call the tool with. */
export const CALL_SCRIPT = "http.get(URL);\n";

/** Maestro allows 5000 ms for one request, so longer waits are several. */
const MAX_WAIT_MS = 4500;
/** How long a settled screen may still be moving before the picture. */
const ANIMATION_MS = 3000;
const ERASE_CHARACTERS = 200;
/** One swipe covers at most this part of the screen's height; a longer scroll takes several. */
const SWIPE_PART = 0.5;
const SWIPE_MS = 500;

const SCHEME = /^[a-z][a-z\d+.-]*:/iu;
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

/** SPEC 4's key names as Maestro knows them; which of them a device kind takes is checked with the yaml. */
const KEYS: Readonly<Record<string, string>> = {
	back: "back",
	backspace: "Backspace",
	center: "Remote Dpad Center",
	down: "Remote Dpad Down",
	enter: "Enter",
	left: "Remote Dpad Left",
	menu: "Remote Menu",
	"play-pause": "Remote Media Play Pause",
	right: "Remote Dpad Right",
	tab: "tab",
	up: "Remote Dpad Up",
};

export type Phase = "act" | "find" | "open" | "typed" | "unique";

export type FlowOptions = {
	appId: string;
	job: JourneyJob | ShotJob;
	/** The tool's server on 127.0.0.1. */
	origin: string;
	/** The screen's size in the units Maestro swipes in, and how many make a logical pixel, for `scroll.by`. */
	screen: { height: number; unit: number; width: number };
	/** Filming a journey: how long before and after the steps. */
	film?: { leadMs: number; tailMs: number };
	/** `timeouts.step`. */
	stepTimeoutMs: number;
	wipe: boolean;
};

type Command = Record<string, unknown> | string;

/** `open: /` starts the app fresh; anything with a scheme is a link. Other values cannot be opened. */
export const canOpen = (open: string): boolean => open === "/" || SCHEME.test(open);

/** Maestro reads `${…}` as a script anywhere in a flow. */
const literal = (text: string): string => text.replaceAll("${", "\\${");

/** Maestro reads selectors as patterns that ignore case: escape, match the case, and allow outer spaces. */
export const pattern = (value: string): string => `(?-i)\\s*${value.trim().replace(SPECIAL, "\\$&")}\\s*`;

export const targetKind = (target: Target): { kind: "id" | "label" | "text"; value: string } => {
	const { id, label, text } = target as { id?: string; label?: string; text?: string };
	if (id !== undefined) {
		return { kind: "id", value: id };
	}
	return text === undefined ? { kind: "label", value: label ?? "" } : { kind: "text", value: text };
};

const selector = (target: Target, index = target.nth): Record<string, unknown> => {
	const { kind, value } = targetKind(target);
	return { [kind === "id" ? "id" : "text"]: pattern(value), ...(index === undefined ? {} : { index }) };
};

const labelOf = (step: number, phase: Phase): string => `${step}:${phase}`;

/** Waits for the target, and without `nth` makes sure there is no second match. */
const find = (step: number, target: Target, timeoutMs: number): Command[] => [
	{ extendedWaitUntil: { label: labelOf(step, "find"), timeout: timeoutMs, visible: selector(target) } },
	...(target.nth === undefined ? [{ assertNotVisible: { ...selector(target, 1), label: labelOf(step, "unique") } }] : []),
];

type Flow = FlowOptions & { commands: Command[] };

const call = (flow: Flow, step: number, route: string): void => {
	const env = { URL: `${flow.origin}${route}` };
	flow.commands.push({ runScript: { env, file: "call.js", label: labelOf(step, "act") } });
};

const wait = (flow: Flow, step: number, ms: number): void => {
	for (let left = ms; left > 0; left -= MAX_WAIT_MS) {
		call(flow, step, `/wait?ms=${Math.min(left, MAX_WAIT_MS)}`);
	}
};

/** The job's first `open` always starts the app, so that a link has a fresh app to arrive in. */
const openApp = (flow: Flow, step: number, value: string, first: boolean): void => {
	if (value === "/" || first) {
		flow.commands.push({ launchApp: { clearState: first && flow.wipe, label: labelOf(step, "open"), stopApp: true } });
	}
	if (value !== "/") {
		flow.commands.push({ openLink: { label: labelOf(step, "open"), link: literal(value) } });
	}
};

const tap = (flow: Flow, step: number, target: Target): void => {
	flow.commands.push(...find(step, target, flow.stepTimeoutMs), {
		tapOn: { ...selector(target), label: labelOf(step, "act") },
	});
};

const swipeBy = (flow: Flow, step: number, by: number): void => {
	const { height, unit, width } = flow.screen;
	// At least 1, so that a screen that could not be measured cannot loop forever.
	const most = Math.max(1, Math.floor(height * SWIPE_PART));
	const x = Math.round(width / 2);
	const middle = height / 2;
	for (let left = Math.round(Math.abs(by) * unit); left > 0; left -= most) {
		const half = (Math.sign(by) * Math.min(left, most)) / 2;
		flow.commands.push({
			swipe: {
				duration: SWIPE_MS,
				end: `${x},${Math.round(middle - half)}`,
				label: labelOf(step, "act"),
				start: `${x},${Math.round(middle + half)}`,
			},
		});
	}
};

const scrollStep = (flow: Flow, step: number, scroll: Extract<PlanStep, { scroll: unknown }>["scroll"]): void => {
	const { by, to } = scroll as { by?: number; to?: Target };
	if (by !== undefined) {
		swipeBy(flow, step, by);
		return;
	}
	flow.commands.push({
		scrollUntilVisible: {
			direction: "DOWN",
			element: selector(to as Target),
			label: labelOf(step, "find"),
			timeout: flow.stepTimeoutMs,
			visibilityPercentage: 100,
		},
	});
};

const typeStep = (flow: Flow, step: number, { into, text }: { into?: Target; text: string }): void => {
	if (into !== undefined) {
		tap(flow, step, into);
		flow.commands.push({ eraseText: { charactersToErase: ERASE_CHARACTERS, label: labelOf(step, "act") } });
	}
	flow.commands.push({ inputText: { label: labelOf(step, "act"), text: literal(text) } });
	if (into === undefined) {
		// Maestro types into nothing without a word, so the text must show up somewhere.
		const visible = { text: `(?s).*${pattern(text).slice("(?-i)\\s*".length)}.*` };
		flow.commands.push({ extendedWaitUntil: { label: labelOf(step, "typed"), timeout: flow.stepTimeoutMs, visible } });
	}
};

const addStep = (flow: Flow, step: PlanStep, index: number): void => {
	if ("open" in step) {
		openApp(flow, index, step.open, false);
	} else if ("tap" in step) {
		tap(flow, index, step.tap);
	} else if ("waitFor" in step) {
		const { timeoutMs } = step.waitFor;
		const visible = selector(step.waitFor);
		flow.commands.push({ extendedWaitUntil: { label: labelOf(index, "find"), timeout: timeoutMs, visible } });
	} else if ("wait" in step) {
		wait(flow, index, step.wait);
	} else if ("press" in step) {
		const key = KEYS[step.press] as string;
		flow.commands.push({ pressKey: { key, label: labelOf(index, "act") } });
	} else if ("type" in step) {
		typeStep(flow, index, step.type);
	} else if ("scroll" in step) {
		scrollStep(flow, index, step.scroll);
	}
};

export const buildFlow = (options: FlowOptions): string => {
	const { appId, film, job } = options;
	const flow: Flow = { ...options, commands: [] };
	const end = job.steps.length;

	openApp(flow, -1, job.open, true);
	wait(flow, -1, job.settleMs);
	if (film !== undefined) {
		call(flow, -1, "/film/start");
		wait(flow, -1, film.leadMs);
	}
	for (const [index, step] of job.steps.entries()) {
		addStep(flow, step, index);
	}
	if (film !== undefined) {
		wait(flow, end, film.tailMs);
		call(flow, end, "/film/end");
	}
	if (job.type === "shot") {
		wait(flow, end, job.waitMs);
		flow.commands.push(
			{ waitForAnimationToEnd: { label: labelOf(end, "act"), timeout: ANIMATION_MS } },
			{ takeScreenshot: { label: labelOf(end, "act"), path: SHOT_NAME } }
		);
	}
	// JSON is YAML, so nothing needs quoting by hand.
	return `appId: ${JSON.stringify(appId)}\n---\n${JSON.stringify(flow.commands, null, 2)}\n`;
};
