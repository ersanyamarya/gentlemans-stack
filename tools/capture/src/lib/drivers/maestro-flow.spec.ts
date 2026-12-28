import { describe, expect, it } from "vitest";
import type { JourneyJob, PlanStep, ShotJob } from "../protocol.ts";
import type { FlowOptions } from "./maestro-flow.ts";
import { buildFlow, canOpen, pattern, targetKind } from "./maestro-flow.ts";

const ORIGIN = "http://127.0.0.1:4000";
const LABEL_SHAPE = /^-?\d+:(?:act|find|open|typed|unique)$/u;

type Command = Record<string, Record<string, unknown>>;

const shot = (steps: PlanStep[] = [], extra: Partial<ShotJob> = {}): ShotJob => ({
	file: "home.png",
	id: "s1",
	name: "home",
	open: "/",
	settleMs: 0,
	steps,
	theme: "light",
	type: "shot",
	waitMs: 0,
	...extra,
});

const journey = (steps: PlanStep[] = [], extra: Partial<JourneyJob> = {}): JourneyJob => ({
	id: "j1",
	name: "tour",
	open: "/",
	settleMs: 0,
	steps,
	theme: "light",
	type: "journey",
	...extra,
});

const build = (job: ShotJob | JourneyJob, options: Partial<FlowOptions> = {}): { commands: Command[]; head: string } => {
	const text = buildFlow({
		appId: "com.sanyamarya.demo",
		job,
		origin: ORIGIN,
		screen: { height: 800, unit: 1, width: 400 },
		stepTimeoutMs: 10_000,
		wipe: false,
		...options,
	});
	const [head = "", body = "[]"] = text.split("\n---\n");
	return { commands: JSON.parse(body) as Command[], head };
};

const kinds = (commands: Command[]): string[] => commands.map((command) => Object.keys(command)[0] ?? "");

/** The commands between the launch and a shot's closing picture, so a step's own commands can be compared exactly. */
const body = (commands: Command[]): Command[] => commands.slice(1, kinds(commands).includes("takeScreenshot") ? -2 : undefined);

/** Every `runScript` call as [label, path], the path without the origin. */
const calls = (commands: Command[]): [string, string][] =>
	commands
		.filter((command) => "runScript" in command)
		.map((command) => {
			const run = command.runScript as { env: { URL: string }; label: string };
			return [run.label, run.env.URL.replace(ORIGIN, "")];
		});

const swipes = (commands: Command[]): { end: string; start: string }[] =>
	commands
		.filter((command) => "swipe" in command)
		.map((command) => {
			const { end, start } = command.swipe as { end: string; start: string };
			return { end, start };
		});

describe("maestro flow header and launch", () => {
	it("names the app in a YAML header before the commands", () => {
		expect(build(shot()).head).toBe('appId: "com.sanyamarya.demo"');
	});

	it("starts a shot fresh and keeps app data, unless the demo wipes it", () => {
		expect(build(shot()).commands[0]).toEqual({ launchApp: { clearState: false, label: "-1:open", stopApp: true } });
		expect(build(shot(), { wipe: true }).commands[0]).toEqual({ launchApp: { clearState: true, label: "-1:open", stopApp: true } });
	});

	it("opens a link after the fresh launch, and only the first open clears data", () => {
		expect(build(shot([], { open: "myapp://home" }), { wipe: true }).commands.slice(0, 2)).toEqual([
			{ launchApp: { clearState: true, label: "-1:open", stopApp: true } },
			{ openLink: { label: "-1:open", link: "myapp://home" } },
		]);
	});

	it("restarts the app for a `/` step in the middle of a journey without clearing data", () => {
		const { commands } = build(journey([{ open: "/" }, { open: "https://example.com" }]), { wipe: true });
		expect(commands.slice(0, 3)).toEqual([
			{ launchApp: { clearState: true, label: "-1:open", stopApp: true } },
			{ launchApp: { clearState: false, label: "0:open", stopApp: true } },
			{ openLink: { label: "1:open", link: "https://example.com" } },
		]);
	});

	it("opens a link step without restarting the app", () => {
		const { commands } = build(journey([{ open: "myapp://a" }]));
		expect(commands.filter((command) => "launchApp" in command)).toHaveLength(1);
		expect(commands).toContainEqual({ openLink: { label: "0:open", link: "myapp://a" } });
	});

	it("escapes `${` in a link so Maestro does not read it as a script", () => {
		// biome-ignore lint/suspicious/noTemplateCurlyInString: the test text must hold a literal ${ to check it is escaped
		const { commands } = build(journey([{ open: "myapp://x?a=${b}" }]));
		// biome-ignore lint/suspicious/noTemplateCurlyInString: the expected text holds the escaped ${
		expect(commands).toContainEqual({ openLink: { label: "0:open", link: "myapp://x?a=\\${b}" } });
	});
});

describe("maestro flow steps", () => {
	it("taps a text without nth by waiting for it and checking there is no second match", () => {
		expect(body(build(shot([{ tap: { text: "Go" } }])).commands)).toEqual([
			{ extendedWaitUntil: { label: "0:find", timeout: 10_000, visible: { text: "(?-i)\\s*Go\\s*" } } },
			{ assertNotVisible: { index: 1, label: "0:unique", text: "(?-i)\\s*Go\\s*" } },
			{ tapOn: { label: "0:act", text: "(?-i)\\s*Go\\s*" } },
		]);
	});

	it("taps the nth match and skips the uniqueness check", () => {
		expect(body(build(shot([{ tap: { id: "save", nth: 2 } }])).commands)).toEqual([
			{ extendedWaitUntil: { label: "0:find", timeout: 10_000, visible: { id: "(?-i)\\s*save\\s*", index: 2 } } },
			{ tapOn: { id: "(?-i)\\s*save\\s*", index: 2, label: "0:act" } },
		]);
	});

	it("selects by label as a text match", () => {
		expect(build(shot([{ tap: { label: "Save" } }])).commands).toContainEqual({
			tapOn: { label: "0:act", text: "(?-i)\\s*Save\\s*" },
		});
	});

	it("waits for a target with the step's own timeout", () => {
		expect(body(build(shot([{ waitFor: { text: "Ready", timeoutMs: 2500 } }])).commands)).toEqual([
			{ extendedWaitUntil: { label: "0:find", timeout: 2500, visible: { text: "(?-i)\\s*Ready\\s*" } } },
		]);
	});

	it("maps enter and backspace to Maestro's key names", () => {
		expect(body(build(shot([{ press: "enter" }, { press: "backspace" }])).commands)).toEqual([
			{ pressKey: { key: "Enter", label: "0:act" } },
			{ pressKey: { key: "Backspace", label: "1:act" } },
		]);
	});

	it("taps the field, clears it, then types", () => {
		const steps = body(build(shot([{ type: { into: { id: "name" }, text: "Ada" } }])).commands);
		expect(kinds(steps)).toEqual(["extendedWaitUntil", "assertNotVisible", "tapOn", "eraseText", "inputText"]);
		expect(steps.at(-2)).toEqual({ eraseText: { charactersToErase: 200, label: "0:act" } });
		expect(steps.at(-1)).toEqual({ inputText: { label: "0:act", text: "Ada" } });
	});

	it("types into the focused field and waits until the text shows", () => {
		expect(body(build(shot([{ type: { text: "Ada" } }])).commands)).toEqual([
			{ inputText: { label: "0:act", text: "Ada" } },
			{ extendedWaitUntil: { label: "0:typed", timeout: 10_000, visible: { text: "(?s).*Ada\\s*.*" } } },
		]);
	});

	it("escapes regex characters in the text it waits for, and `${` in the text it types", () => {
		// biome-ignore lint/suspicious/noTemplateCurlyInString: the test text must hold a literal ${ to check it is escaped
		const { commands } = build(shot([{ type: { text: "a.b*(c)" } }, { type: { text: "${HOME}" } }]));
		expect(commands).toContainEqual({
			extendedWaitUntil: { label: "0:typed", timeout: 10_000, visible: { text: "(?s).*a\\.b\\*\\(c\\)\\s*.*" } },
		});
		// biome-ignore lint/suspicious/noTemplateCurlyInString: the expected text holds the escaped ${
		expect(commands).toContainEqual({ inputText: { label: "1:act", text: "\\${HOME}" } });
	});

	it("scrolls down to a target until it is fully visible", () => {
		expect(body(build(shot([{ scroll: { to: { text: "Footer" } } }])).commands)).toEqual([
			{
				scrollUntilVisible: {
					direction: "DOWN",
					element: { text: "(?-i)\\s*Footer\\s*" },
					label: "0:find",
					timeout: 10_000,
					visibilityPercentage: 100,
				},
			},
		]);
	});

	it("swipes by a distance in points, at most half the screen per swipe, in the direction given", () => {
		expect(swipes(build(shot([{ scroll: { by: 1200 } }])).commands)).toEqual([
			{ end: "200,200", start: "200,600" },
			{ end: "200,200", start: "200,600" },
			{ end: "200,200", start: "200,600" },
		]);
		expect(swipes(build(shot([{ scroll: { by: -400 } }])).commands)).toEqual([{ end: "200,600", start: "200,200" }]);
		expect(swipes(build(shot([{ scroll: { by: 500 } }])).commands)).toEqual([
			{ end: "200,200", start: "200,600" },
			{ end: "200,350", start: "200,450" },
		]);
		expect(swipes(build(shot([{ scroll: { by: 0 } }])).commands)).toEqual([]);
	});

	it("gives a swipe its duration and the step's label", () => {
		expect(body(build(shot([{ scroll: { by: 400 } }])).commands)).toEqual([
			{ swipe: { duration: 500, end: "200,200", label: "0:act", start: "200,600" } },
		]);
	});

	it("labels every command with its step and phase", () => {
		const { commands } = build(
			journey([{ open: "myapp://a" }, { tap: { text: "Go" } }, { type: { text: "x" } }, { scroll: { by: 100 } }, { wait: 6000 }], {
				settleMs: 500,
			}),
			{ film: { leadMs: 3000, tailMs: 1000 } }
		);
		const labels = commands.map((command) => Object.values(command)[0]?.label as string);
		for (const label of labels) {
			expect(label).toMatch(LABEL_SHAPE);
		}
		expect(labels).toEqual(expect.arrayContaining(["-1:act", "0:open", "1:find", "3:act", "4:act"]));
	});
});

describe("maestro flow waits, filming and pictures", () => {
	it("splits a long wait into calls of at most 4500 ms", () => {
		expect(calls(build(shot([{ wait: 10_000 }])).commands)).toEqual([
			["0:act", "/wait?ms=4500"],
			["0:act", "/wait?ms=4500"],
			["0:act", "/wait?ms=1000"],
		]);
	});

	it("makes no wait call for a zero wait", () => {
		expect(calls(build(shot([{ wait: 0 }])).commands)).toEqual([]);
	});

	it("waits for the settle time before the first step", () => {
		expect(calls(build(shot([], { settleMs: 1000 })).commands)).toEqual([["-1:act", "/wait?ms=1000"]]);
	});

	it("starts filming after the settle time and before the steps, and ends after the tail", () => {
		const { commands } = build(journey([{ tap: { text: "Go" } }], { settleMs: 500 }), { film: { leadMs: 3000, tailMs: 1000 } });
		expect(calls(commands)).toEqual([
			["-1:act", "/wait?ms=500"],
			["-1:act", "/film/start"],
			["-1:act", "/wait?ms=3000"],
			["1:act", "/wait?ms=1000"],
			["1:act", "/film/end"],
		]);
		expect(kinds(commands).indexOf("tapOn")).toBeGreaterThan(kinds(commands).indexOf("runScript"));
	});

	it("makes no film call without film settings, and never films a shot", () => {
		expect(calls(build(journey([{ tap: { text: "Go" } }])).commands)).toEqual([]);
		expect(calls(build(shot([{ tap: { text: "Go" } }])).commands)).toEqual([]);
	});

	it("takes the picture of a shot after its wait and after the animation settles", () => {
		const { commands } = build(shot([{ tap: { text: "Go" } }], { waitMs: 2000 }));
		expect(commands.slice(-3)).toEqual([
			{ runScript: { env: { URL: `${ORIGIN}/wait?ms=2000` }, file: "call.js", label: "1:act" } },
			{ waitForAnimationToEnd: { label: "1:act", timeout: 3000 } },
			{ takeScreenshot: { label: "1:act", path: "shot" } },
		]);
	});

	it("never takes a picture of a journey", () => {
		const { commands } = build(journey([{ tap: { text: "Go" } }]));
		expect(kinds(commands)).not.toContain("takeScreenshot");
		expect(kinds(commands)).not.toContain("waitForAnimationToEnd");
	});
});

describe("maestro selectors and targets", () => {
	it("trims a selector and escapes regex characters, keeping the match case-sensitive", () => {
		expect(pattern("  Go  ")).toBe("(?-i)\\s*Go\\s*");
		expect(pattern("a.b+c?(d)[e]{f}|g^h$")).toBe("(?-i)\\s*a\\.b\\+c\\?\\(d\\)\\[e\\]\\{f\\}\\|g\\^h\\$\\s*");
	});

	it("reads which kind of target an object is", () => {
		expect(targetKind({ id: "a" })).toEqual({ kind: "id", value: "a" });
		expect(targetKind({ text: "b" })).toEqual({ kind: "text", value: "b" });
		expect(targetKind({ label: "c" })).toEqual({ kind: "label", value: "c" });
	});

	it("opens only `/` and links with a scheme", () => {
		expect(canOpen("/")).toBe(true);
		expect(canOpen("myapp://home")).toBe(true);
		expect(canOpen("https://example.com")).toBe(true);
		expect(canOpen("/settings")).toBe(false);
		expect(canOpen("top")).toBe(false);
		expect(canOpen("")).toBe(false);
	});
});
