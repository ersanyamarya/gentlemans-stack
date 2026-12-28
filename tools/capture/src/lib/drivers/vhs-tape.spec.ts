import { describe, expect, it } from "vitest";
import type { JourneyJob, PlanStep, ShotJob } from "../protocol.ts";
import { buildTape, openScript, waitPattern } from "./vhs-tape.ts";

const shot = (steps: PlanStep[] = []): ShotJob => ({
	file: "home.png",
	id: "s1",
	name: "home",
	open: "top",
	settleMs: 1000,
	steps,
	theme: "light",
	type: "shot",
	waitMs: 2000,
});

const journey = (steps: PlanStep[]): JourneyJob => ({
	id: "j1",
	name: "tour",
	open: "top",
	settleMs: 1000,
	steps,
	theme: "dark",
	type: "journey",
});

const linesOf = (steps: PlanStep[]): string[] => buildTape({ fontSize: 16, job: shot(steps), size: [80, 24] }).text.split("\n");

/** The lines the steps of a screenshot became. */
const stepLinesOf = (steps: PlanStep[]): string[] => {
	const lines = linesOf(steps);
	return lines.slice(lines.indexOf("Show") + 1, lines.indexOf("Sleep 2000ms"));
};

describe("buildTape", () => {
	it("draws the asked columns and rows at twice the font size, hides the start and takes the picture", () => {
		const lines = linesOf([]);

		expect(lines).toEqual(
			expect.arrayContaining(["Set Columns 80", "Set Rows 24", "Set FontSize 32", "Set Padding 32", "Set TypingSpeed 10ms"])
		);
		expect(lines.slice(lines.indexOf("Hide"))).toEqual([
			"Hide",
			'Type@1ms "sh run.sh"',
			"Enter",
			"Sleep 1000ms",
			"Show",
			"Sleep 2000ms",
			"Screenshot shot.png",
			"Sleep 200ms",
			"",
		]);
		expect(lines.join("\n")).not.toContain("Output");
	});

	it("sets the colours of the theme", () => {
		const themeLine = (job: JourneyJob | ShotJob): Record<string, string> => {
			const line = buildTape({ fontSize: 16, job, size: [80, 24] })
				.text.split("\n")
				.find((candidate) => candidate.startsWith("Set Theme "));
			return JSON.parse((line ?? "").slice("Set Theme ".length));
		};

		expect(themeLine(shot())).toMatchObject({ background: "#ffffff", black: "#24292f", brightWhite: "#8c959f" });
		expect(themeLine(journey([]))).toMatchObject({ background: "#0d1117", cursor: "#e6edf3", red: "#ff7b72" });
	});

	it("films a journey after its leading waits, and keeps the last change on screen", () => {
		const tape = buildTape({
			fontSize: 16,
			job: journey([
				{ waitFor: { text: "ready", timeoutMs: 5000 } },
				{ press: "enter" },
				{ waitFor: { text: "done", timeoutMs: 9 } },
			]),
			size: [80, 24],
		});
		const lines = tape.text.split("\n");

		expect(lines).toContain("Output video.mp4");
		expect(lines.slice(lines.indexOf("Sleep 1000ms") + 1)).toEqual([
			"Wait+Screen@5000ms /ready/",
			"Show",
			"Enter",
			"Sleep 100ms",
			"Wait+Screen@9ms /done/",
			"Sleep 500ms",
			"",
		]);
		expect(tape.waits).toEqual([0, 2]);
	});

	it("hides a journey that only waits", () => {
		const lines = buildTape({ fontSize: 16, job: journey([{ waitFor: { text: "a", timeoutMs: 1 } }]), size: [80, 24] }).text.split(
			"\n"
		);

		expect(lines.indexOf("Show")).toBeGreaterThan(lines.indexOf("Wait+Screen@1ms /a/"));
	});

	it("types any text, with line breaks, tabs and every quote character", () => {
		expect(stepLinesOf([{ type: { text: `say "it's" \`x\`\n\tok` } }])).toEqual([
			'Type `say "it\'s" `',
			`Type "\`x\`"`,
			"Enter",
			"Tab",
			'Type "ok"',
			"Sleep 100ms",
		]);
	});

	it.each([
		["escape", "Escape"],
		["pagedown", "PageDown"],
		["q", 'Type "q"'],
		["minus", 'Type "-"'],
		["ctrl-c", "Ctrl+c"],
		["shift-ctrl-p", "Ctrl+Shift+p"],
		["alt-enter", "Alt+Enter"],
		["shift-tab", "Shift+Tab"],
		["ctrl-minus", "Ctrl+-"],
	])("presses %s", (press, line) => {
		expect(stepLinesOf([{ press }])).toEqual([line, "Sleep 100ms"]);
	});

	it("waits and refuses what a terminal cannot do", () => {
		expect(stepLinesOf([{ wait: 300 }])).toEqual(["Sleep 300ms"]);
		expect(() => linesOf([{ tap: { text: "x" } }])).toThrow("a terminal cannot do the step");
		expect(() => linesOf([{ press: "nope" }])).toThrow('unknown key "nope"');
	});
});

describe("waitPattern", () => {
	it("matches the text as it is, also with slashes", () => {
		const pattern = waitPattern("a/b (x) [1] $5.* + ?|{}^\\");

		expect(pattern).not.toContain("/");
		expect(new RegExp(pattern, "u").test("a/b (x) [1] $5.* + ?|{}^\\")).toBe(true);
	});
});

describe("openScript", () => {
	it("quotes the folder, the command and the status file", () => {
		expect(openScript("/a b", "echo 'hi'", "/t/status")).toBe(
			[
				"cd '/a b' || exit 1",
				"printf '\\033[H\\033[2J\\033[3J'",
				"sh -c 'echo '\\''hi'\\'''",
				"status=$?",
				`[ "$status" -eq 0 ] || echo "$status" > '/t/status'`,
				"",
			].join("\n")
		);
	});
});
