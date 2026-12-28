import {
	DRIVER_KINDS,
	DRIVER_MODIFIERS,
	DRIVER_STEPS,
	DRIVER_TARGETS,
	DRIVER_UNSUPPORTED_KEYS,
	MAESTRO_ANDROID_KEYS,
	MAESTRO_IOS_KEYS,
	STEP_WORDS,
	TARGET_KEYS,
	TARGET_KINDS,
	WAIT_TARGET_KEYS,
} from "../constants.ts";
import type { Context } from "../context.ts";
import { isRecord, joinPath, typeMessage } from "../messages.ts";
import { openProblem, parseKey } from "../rules.ts";
import type {
	DeviceKind,
	Driver,
	HarnessConfig,
	Modifier,
	ScrollValue,
	Step,
	StepWord,
	Target,
	TargetKind,
	WaitForValue,
} from "../types.ts";

/** Everything a step needs beyond the context: the declared harness, and the kinds of the devices it runs on. */
export type StepScope = Context & { harness: HarnessConfig | undefined; kinds: readonly DeviceKind[] };

const VHS_LETTER = /^[a-z]$/iu;
const VHS_CTRL_KEYS = ["backspace", "down", "enter", "left", "minus", "right", "space", "up"];
const VHS_ALT_SHIFT_KEYS = ["enter", "tab"];

type TargetValue = Target & { timeoutMs?: number };

/** The harness whose `steps` and `targets` apply: only when the driver is `harness`. */
const declaredHarness = (scope: StepScope): HarnessConfig | undefined => (scope.driver === "harness" ? scope.harness : undefined);

const targetAccepted = (scope: StepScope, kind: TargetKind, stepWord: StepWord, driver: Driver): boolean => {
	const harness = declaredHarness(scope);
	if (harness !== undefined) {
		return harness.targets.includes(kind);
	}
	return DRIVER_TARGETS[driver].includes(kind) || (driver === "vhs" && stepWord === "waitFor" && kind === "text");
};

/** The driver must be able to find the target kind, and support `nth` when it is given. */
const checkTargetDriver = (scope: StepScope, kind: TargetKind, stepWord: StepWord, targetPath: string, hasNth: boolean): void => {
	const { driver } = scope;
	if (driver === undefined) {
		return;
	}
	if (!targetAccepted(scope, kind, stepWord, driver)) {
		const message = declaredHarness(scope)
			? `this harness does not list "${kind}" in harness.targets`
			: `driver "${driver}" cannot find by ${kind}`;
		scope.add(joinPath(targetPath, kind), message);
	}
	if (hasNth && driver === "vhs") {
		scope.add(joinPath(targetPath, "nth"), `driver "${driver}" does not support nth`);
	}
};

/** SPEC 4: a target has exactly one of `id`, `text`, `label`, and an optional `nth` (and `timeoutMs` for `waitFor`). */
export const validateTarget = (
	scope: StepScope,
	value: unknown,
	targetPath: string,
	stepWord: StepWord,
	allowTimeout: boolean
): TargetValue | undefined => {
	if (!isRecord(value)) {
		scope.add(targetPath, typeMessage("a map", value));
		return undefined;
	}
	scope.read.checkAllowedKeys(value, targetPath, allowTimeout ? WAIT_TARGET_KEYS : TARGET_KEYS);
	const present = TARGET_KINDS.filter((candidate) => value[candidate] !== undefined);
	const [kind] = present;
	if (present.length !== 1 || kind === undefined) {
		scope.add(targetPath, "use exactly one of id, text and label");
		return undefined;
	}
	const text = scope.read.readString(value[kind], joinPath(targetPath, kind));
	if (text === undefined) {
		return undefined;
	}
	const trimmed = text.trim();
	if (trimmed.length === 0) {
		scope.add(joinPath(targetPath, kind), "must not be empty");
		return undefined;
	}
	const nth =
		value.nth === undefined ? undefined : scope.read.readWhole(value.nth, joinPath(targetPath, "nth"), { max: 1_000_000, min: 0 });
	const timeoutMs =
		allowTimeout && value.timeoutMs !== undefined
			? scope.read.readWhole(value.timeoutMs, joinPath(targetPath, "timeoutMs"), { max: 600_000, min: 1 })
			: undefined;
	checkTargetDriver(scope, kind, stepWord, targetPath, value.nth !== undefined);
	return {
		[kind]: trimmed,
		...(nth === undefined ? {} : { nth }),
		...(timeoutMs === undefined ? {} : { timeoutMs }),
	} as TargetValue;
};

/** Whether the driver can do this key on this kind of device at all (SPEC 5.1, keys). */
const unsupportedKey = (driver: Driver, key: string, kind: DeviceKind): boolean => {
	if (DRIVER_UNSUPPORTED_KEYS[driver].includes(key)) {
		return true;
	}
	if (driver !== "maestro") {
		return false;
	}
	const list = kind === "android-emulator" ? MAESTRO_ANDROID_KEYS : MAESTRO_IOS_KEYS;
	return !list.includes(key);
};

/** VHS takes few modified keys: letters with one of Ctrl, Alt and Shift, and a short list of named keys. */
const vhsRefusesChord = (key: string, modifiers: readonly Modifier[]): boolean => {
	const [first] = modifiers;
	if (first === undefined || VHS_LETTER.test(key)) {
		return modifiers.includes("alt") && modifiers.includes("shift") && !modifiers.includes("ctrl");
	}
	if (modifiers.includes("ctrl")) {
		return !VHS_CTRL_KEYS.includes(key);
	}
	return modifiers.length > 1 || !VHS_ALT_SHIFT_KEYS.includes(key);
};

/** Keys: the name must be known to the tool, and then the driver must be able to press it on these kinds. */
const checkKey = (scope: StepScope, rawKey: string, keyPath: string): void => {
	const parsed = parseKey(rawKey);
	if (parsed === null) {
		scope.add(keyPath, `unknown key "${rawKey}"`);
		return;
	}
	const { driver } = scope;
	if (driver === undefined || driver === "harness") {
		return;
	}
	const { kinds } = scope;
	const refused =
		parsed.modifiers.some((modifier) => !DRIVER_MODIFIERS[driver].includes(modifier)) ||
		(driver === "vhs" && vhsRefusesChord(parsed.key, parsed.modifiers));
	if (refused) {
		const kind = kinds[0] ?? DRIVER_KINDS[driver][0] ?? "browser";
		scope.add(keyPath, `driver "${driver}" cannot press "${rawKey}" on ${kind}`);
		return;
	}
	const badKind =
		kinds.find((kind) => unsupportedKey(driver, parsed.key, kind)) ?? (kinds.length === 0 ? DRIVER_KINDS[driver][0] : undefined);
	if (badKind !== undefined && unsupportedKey(driver, parsed.key, badKind)) {
		scope.add(keyPath, `driver "${driver}" cannot press "${rawKey}" on ${badKind}`);
	}
};

/** Whether the driver knows this step word at all, and whether `open` is allowed here (vhs opens once). */
const checkStepWord = (scope: StepScope, word: StepWord, stepPath: string, allowOpen: boolean): void => {
	const { driver } = scope;
	if (driver === undefined) {
		return;
	}
	if (driver === "harness") {
		const harness = declaredHarness(scope);
		if (harness !== undefined && !harness.steps.includes(word)) {
			scope.add(stepPath, `this harness does not list "${word}" in harness.steps`);
		}
	} else if (!DRIVER_STEPS[driver].includes(word)) {
		scope.add(stepPath, `driver "${driver}" cannot do "${word}"`);
	}
	if (driver === "vhs" && word === "open" && !allowOpen) {
		scope.add(stepPath, 'driver "vhs" can open only once');
	}
};

const stepOpen = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	const open = scope.read.readString(value, wordPath, { required: true });
	if (open === undefined) {
		return undefined;
	}
	const problem = scope.driver === "flutter" || scope.driver === "playwright" ? openProblem(open, scope.playwright) : undefined;
	if (problem !== undefined) {
		scope.add(wordPath, problem);
		return undefined;
	}
	return { open };
};

const stepTap = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	const target = validateTarget(scope, value, wordPath, "tap", false);
	return target === undefined ? undefined : { tap: target };
};

/** `type` is a string, or `{ text, into }`; `into` is a target, which vhs cannot use. */
const stepType = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	if (typeof value === "string") {
		return { type: value };
	}
	if (!isRecord(value)) {
		scope.add(wordPath, typeMessage("a map", value));
		return undefined;
	}
	scope.read.checkAllowedKeys(value, wordPath, ["text", "into"]);
	const text = scope.read.readString(value.text, joinPath(wordPath, "text"), { nonEmpty: false, required: true });
	if (scope.driver === "vhs" && value.into !== undefined) {
		scope.add(joinPath(wordPath, "into"), `driver "${scope.driver}" does not support into`);
	}
	const into = value.into === undefined ? undefined : validateTarget(scope, value.into, joinPath(wordPath, "into"), "type", false);
	if (text === undefined) {
		return undefined;
	}
	return { type: into === undefined ? { text } : { into, text } };
};

const stepPress = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	const key = scope.read.readString(value, wordPath, { required: true });
	if (key === undefined) {
		return undefined;
	}
	checkKey(scope, key, wordPath);
	return { press: key };
};

const readScrollBy = (scope: StepScope, value: unknown, byPath: string): number | undefined => {
	const by = scope.read.readNumber(value, byPath, { max: 10_000, min: -10_000 });
	if (by === 0) {
		scope.add(byPath, "must not be 0");
		return undefined;
	}
	return by;
};

/** `in` names the scrolling area. Maestro and vhs cannot pick one. */
const readScrollIn = (scope: StepScope, value: unknown, wordPath: string): Target | undefined => {
	if (value === undefined) {
		return undefined;
	}
	if (scope.driver === "maestro" || scope.driver === "vhs") {
		scope.add(joinPath(wordPath, "in"), `driver "${scope.driver}" does not support in`);
	}
	return validateTarget(scope, value, joinPath(wordPath, "in"), "scroll", false);
};

const stepScroll = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	if (!isRecord(value)) {
		scope.add(wordPath, typeMessage("a map", value));
		return undefined;
	}
	scope.read.checkAllowedKeys(value, wordPath, ["by", "to", "in"]);
	const hasBy = value.by !== undefined;
	const hasTo = value.to !== undefined;
	if (hasBy === hasTo) {
		scope.add(wordPath, "use exactly one of by and to");
	}
	const by = hasBy ? readScrollBy(scope, value.by, joinPath(wordPath, "by")) : undefined;
	const to = hasTo ? validateTarget(scope, value.to, joinPath(wordPath, "to"), "scroll", false) : undefined;
	const inArea = readScrollIn(scope, value.in, wordPath);
	if (by !== undefined) {
		return { scroll: { by, ...(inArea === undefined ? {} : { in: inArea }) } as ScrollValue };
	}
	if (to !== undefined) {
		return { scroll: { ...(inArea === undefined ? {} : { in: inArea }), to } as ScrollValue };
	}
	return undefined;
};

const stepWait = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	const wait = scope.read.readWhole(value, wordPath, { max: 60_000, min: 1 });
	return wait === undefined ? undefined : { wait };
};

const stepWaitFor = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	const target = validateTarget(scope, value, wordPath, "waitFor", true);
	return target === undefined ? undefined : { waitFor: target as WaitForValue };
};

const stepDo = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	const action = scope.read.readString(value, wordPath, { required: true });
	return action === undefined ? undefined : { do: action };
};

const readPopupSize = (scope: StepScope, value: unknown, wordPath: string): [number, number] | undefined => {
	if (!Array.isArray(value) || value.length !== 2) {
		scope.add(wordPath, "use [width, height]");
		return undefined;
	}
	const width = scope.read.readWhole(value[0], joinPath(wordPath, 0), { max: 800, min: 25 });
	const height = scope.read.readWhole(value[1], joinPath(wordPath, 1), { max: 600, min: 25 });
	return width === undefined || height === undefined ? undefined : [width, height];
};

const stepPopup = (scope: StepScope, value: unknown, wordPath: string): Step | undefined => {
	if (scope.driver === "playwright" && scope.playwright?.extension === undefined) {
		scope.add(wordPath, "needs playwright.extension");
		return undefined;
	}
	if (!isRecord(value)) {
		const page = scope.read.readString(value, wordPath, { required: true });
		return page === undefined ? undefined : { popup: { page } };
	}
	scope.read.checkAllowedKeys(value, wordPath, ["dock", "page", "size"]);
	const page = scope.read.readString(value.page, joinPath(wordPath, "page"), { required: true });
	if (value.dock !== undefined && value.dock !== "side") {
		scope.add(joinPath(wordPath, "dock"), 'must be "side"');
	}
	const size = value.size === undefined ? undefined : readPopupSize(scope, value.size, joinPath(wordPath, "size"));
	return page === undefined
		? undefined
		: { popup: { ...(value.dock === "side" ? { dock: "side" as const } : {}), page, ...(size === undefined ? {} : { size }) } };
};

const STEP_READERS: Record<StepWord, (scope: StepScope, value: unknown, wordPath: string) => Step | undefined> = {
	do: stepDo,
	open: stepOpen,
	popup: stepPopup,
	press: stepPress,
	scroll: stepScroll,
	tap: stepTap,
	type: stepType,
	wait: stepWait,
	waitFor: stepWaitFor,
};

/** SPEC 4: one step is a map with exactly one step word. */
export const validateStep = (scope: StepScope, rawStep: unknown, stepPath: string, allowOpen: boolean): Step | undefined => {
	if (!isRecord(rawStep)) {
		scope.add(stepPath, typeMessage("a map", rawStep));
		return undefined;
	}
	const words = Object.keys(rawStep);
	if (words.length !== 1) {
		scope.add(stepPath, "use exactly one step word per step");
		return undefined;
	}
	const word = words[0] ?? "";
	if (!(STEP_WORDS as readonly string[]).includes(word)) {
		scope.add(stepPath, `unknown step "${word}"; use open, tap, type, press, scroll, wait, waitFor, do, popup`);
		return undefined;
	}
	const stepWord = word as StepWord;
	checkStepWord(scope, stepWord, stepPath, allowOpen);
	return STEP_READERS[stepWord](scope, rawStep[word], joinPath(stepPath, word));
};

/** A list of steps. Every bad step is reported; the list is returned only when all of them are valid. */
export const validateSteps = (scope: StepScope, rawSteps: unknown, basePath: string, allowOpen: boolean): Step[] | undefined => {
	if (!Array.isArray(rawSteps)) {
		scope.add(basePath, typeMessage("a list", rawSteps));
		return undefined;
	}
	const result: Step[] = [];
	let ok = true;
	rawSteps.forEach((item, index) => {
		const step = validateStep(scope, item, joinPath(basePath, index), allowOpen && index === 0);
		if (step === undefined) {
			ok = false;
		} else {
			result.push(step);
		}
	});
	return ok ? result : undefined;
};
