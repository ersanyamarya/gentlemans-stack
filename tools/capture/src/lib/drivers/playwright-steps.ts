/// <reference lib="dom" />
import type { Locator, Page } from "playwright-core";
import type { Target } from "../config/index.ts";
import { parseKey } from "../config/rules.ts";
import type { PlanStep } from "../protocol.ts";
import { POPUP, showPopup } from "./playwright-popup.ts";

/** How often a target is looked for again (SPEC 4: "repeated until it matches or the step's time runs out"). */
const POLL_MS = 100;
/** SPEC 4, timing in journeys. */
const SCROLL_MS = 500;
const TYPE_DELAY_MS = 60;

export type StepContext = {
	/** `chrome-extension://<id>/`, for `popup`. */
	extensionUrl?: string;
	/** A journey is filmed, so it scrolls and types at a pace a person can follow. */
	journey: boolean;
	page: Page;
	/** Set while a `popup` step's frame is over the page: targets are looked for in both. */
	popup?: boolean;
	/** `timeouts.step`. */
	timeoutMs: number;
};

const nameOf = (target: Target): { kind: "id" | "label" | "text"; value: string } => {
	if ("id" in target) {
		return { kind: "id", value: target.id };
	}
	return "label" in target ? { kind: "label", value: target.label } : { kind: "text", value: target.text };
};

const locatorOf = (page: Pick<Page, "getByLabel" | "getByTestId" | "getByText">, target: Target): Locator => {
	const { kind, value } = nameOf(target);
	if (kind === "id") {
		return page.getByTestId(value);
	}
	return kind === "label" ? page.getByLabel(value, { exact: true }) : page.getByText(value, { exact: true });
};

/** The element at `index`, counting through one place after the other: the popup first, then the page. */
const nthOf = (places: readonly Locator[], counts: readonly number[], index: number): Locator => {
	let rest = index;
	let place = 0;
	while (rest >= (counts[place] ?? 0)) {
		rest -= counts[place] ?? 0;
		place += 1;
	}
	return (places[place] as Locator).nth(rest);
};

/** The one visible element the target names. Several without `nth` is an error, never the first one silently. */
export const find = async (page: Page, target: Target, timeoutMs: number, popup = false): Promise<Locator> => {
	const { kind, value } = nameOf(target);
	const roots = popup ? [page.frameLocator(POPUP), page] : [page];
	const places = roots.map((root) => locatorOf(root, target).filter({ visible: true }));
	const deadline = Date.now() + timeoutMs;
	while (true) {
		// biome-ignore lint/performance/noAwaitInLoops: one look at a time, until the element shows
		const counts = await Promise.all(places.map((place) => place.count()));
		const count = counts.reduce((sum, one) => sum + one, 0);
		if (target.nth === undefined ? count === 1 : count > target.nth) {
			return nthOf(places, counts, target.nth ?? 0);
		}
		if (Date.now() >= deadline) {
			if (count === 0) {
				throw new Error(`no element with ${kind} "${value}" within ${timeoutMs} ms`);
			}
			if (target.nth === undefined) {
				throw new Error(`${count} elements have ${kind} "${value}"; add nth`);
			}
			throw new Error(`only ${count} elements have ${kind} "${value}", so nth ${target.nth} does not exist`);
		}
		await page.waitForTimeout(POLL_MS);
	}
};

const KEYS: Record<string, string> = {
	backspace: "Backspace",
	delete: "Delete",
	down: "ArrowDown",
	end: "End",
	enter: "Enter",
	escape: "Escape",
	home: "Home",
	left: "ArrowLeft",
	minus: "-",
	pagedown: "PageDown",
	pageup: "PageUp",
	right: "ArrowRight",
	space: "Space",
	tab: "Tab",
	up: "ArrowUp",
};
const MODIFIER_KEYS = { alt: "Alt", cmd: "Meta", ctrl: "Control", shift: "Shift" } as const;

/** `cmd-shift-p` as Playwright writes it: `Meta+Shift+p`. */
export const playwrightKey = (value: string): string => {
	const parsed = parseKey(value);
	if (parsed === null) {
		throw new Error(`unknown key "${value}"`);
	}
	const key = KEYS[parsed.key] ?? (parsed.key.length > 1 ? parsed.key.toUpperCase() : parsed.key);
	return [...parsed.modifiers.map((modifier) => MODIFIER_KEYS[modifier]), key].join("+");
};

/** Runs in the page: whether the focused element, shadow roots included, takes text. */
const hasTextFocus = (): boolean => {
	let element = document.activeElement;
	while (element?.shadowRoot?.activeElement) {
		element = element.shadowRoot.activeElement;
	}
	if (element === null) {
		return false;
	}
	// Monaco, VS Code's editor, takes text in an element that only says `textbox`.
	const textbox = element.getAttribute("role") === "textbox";
	return textbox || element.tagName === "INPUT" || element.tagName === "TEXTAREA" || (element as HTMLElement).isContentEditable;
};

const typeText = async (context: StepContext, value: { into?: Target; text: string }): Promise<void> => {
	const { journey, page, popup, timeoutMs } = context;
	const options = { delay: journey ? TYPE_DELAY_MS : 0 };
	if (value.into !== undefined) {
		const field = await find(page, value.into, timeoutMs, popup);
		await field.click({ timeout: timeoutMs });
		await field.fill("", { timeout: timeoutMs });
		await page.keyboard.type(value.text, options);
		return;
	}
	const inPopup = async (): Promise<boolean> =>
		popup === true && (await page.frameLocator(POPUP).locator("body").evaluate(hasTextFocus));
	if (!((await page.evaluate(hasTextFocus)) || (await inPopup()))) {
		throw new Error("nothing is focused to type into");
	}
	await page.keyboard.type(value.text, options);
};

/** Runs in the page: scrolls one element and says whether it moved. */
const scrollBy = async (element: Node, { by, ms }: { by: number; ms: number }): Promise<"moved" | "still"> => {
	const area = element as Element;
	const before = area.scrollTop;
	area.scrollBy({ behavior: ms > 0 ? "smooth" : "instant", top: by });
	await new Promise((resolve) => setTimeout(resolve, ms));
	return area.scrollTop === before ? "still" : "moved";
};

/** Runs in the page: scrolls the page, or else the first area that scrolls. */
const scrollPage = async ({ by, ms }: { by: number; ms: number }): Promise<"moved" | "nothing" | "still"> => {
	const scrolls = (candidate: Element): boolean =>
		candidate.scrollHeight > candidate.clientHeight && ["auto", "scroll"].includes(getComputedStyle(candidate).overflowY);
	const root = document.scrollingElement;
	const area = root !== null && root.scrollHeight > root.clientHeight ? root : [...document.querySelectorAll("*")].find(scrolls);
	if (!area) {
		return "nothing";
	}
	const before = area.scrollTop;
	area.scrollBy({ behavior: ms > 0 ? "smooth" : "instant", top: by });
	await new Promise((resolve) => setTimeout(resolve, ms));
	return area.scrollTop === before ? "still" : "moved";
};

const scroll = async (context: StepContext, value: Extract<PlanStep, { scroll: unknown }>["scroll"]): Promise<void> => {
	const { journey, page, popup, timeoutMs } = context;
	const ms = journey ? SCROLL_MS : 0;
	if ("to" in value) {
		const target = await find(page, value.to, timeoutMs, popup);
		await target.evaluate(async (element, wait) => {
			element.scrollIntoView({ behavior: wait > 0 ? "smooth" : "instant", block: "center" });
			await new Promise((resolve) => setTimeout(resolve, wait));
		}, ms);
		return;
	}
	const area = value.in === undefined ? null : await (await find(page, value.in, timeoutMs, popup)).elementHandle();
	const amount = { by: value.by, ms };
	const outcome = area === null ? await page.evaluate(scrollPage, amount) : await area.evaluate(scrollBy, amount);
	if (outcome === "nothing") {
		throw new Error("nothing to scroll");
	}
	if (outcome === "still") {
		throw new Error("scroll did not move");
	}
};

/** One step after `open`. `open` needs the browser's addresses, so the driver runs it. */
export const runStep = async (context: StepContext, step: Exclude<PlanStep, { open: string }>): Promise<void> => {
	const { page, timeoutMs } = context;
	if ("tap" in step) {
		await (await find(page, step.tap, timeoutMs, context.popup)).click({ timeout: timeoutMs });
	} else if ("popup" in step) {
		if (context.extensionUrl === undefined) {
			throw new Error("popup needs an extension");
		}
		await showPopup(page, context.extensionUrl, step.popup, timeoutMs);
		context.popup = true;
	} else if ("type" in step) {
		await typeText(context, step.type);
	} else if ("press" in step) {
		await page.keyboard.press(playwrightKey(step.press));
	} else if ("scroll" in step) {
		await scroll(context, step.scroll);
	} else if ("wait" in step) {
		await page.waitForTimeout(step.wait);
	} else if ("waitFor" in step) {
		const { timeoutMs: waitMs, ...target } = step.waitFor;
		await find(page, target, waitMs, context.popup);
	} else {
		throw new Error('driver "playwright" cannot do "do"');
	}
};
