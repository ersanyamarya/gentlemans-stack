import { describe, expect, it } from "vitest";
import { validateConfig } from "./index.ts";

const problemsFor = (step: unknown) =>
	validateConfig(
		{
			app: "x",
			demo: { method: "fakes", wipesAppData: false },
			devices: { iphone: { kind: "ios-simulator" } },
			driver: "flutter",
			screens: [{ name: "home", open: "/", steps: [step] }],
			version: 1,
		},
		process.cwd()
	).problems;

describe("steps that are refused", () => {
	it.each([
		["not a map", 3],
		["a list", []],
		["no action", {}],
		["two actions", { do: "a", wait: 1 }],
		["an unknown action", { jump: 1 }],
		["tap without a target", { tap: {} }],
		["tap with two targets", { tap: { id: "a", text: "b" } }],
		["tap with an unknown key", { tap: { colour: "red", id: "a" } }],
		["tap that is not a map", { tap: 4 }],
		["a negative nth", { tap: { id: "a", nth: -1 } }],
		["type without text", { type: { into: { id: "a" } } }],
		["type of a number", { type: 4 }],
		["an unknown scroll", { scroll: "sideways" }],
		["a scroll that is not a value", { scroll: [] }],
		["a negative wait", { wait: -1 }],
		["a wait that is text", { wait: "1" }],
		["waitFor with a short timeout", { waitFor: { id: "a", timeoutMs: 0 } }],
		["an empty press", { press: "" }],
		["an empty do", { do: "" }],
		["an empty open", { open: "" }],
	])("names the step for %s", (_label, step) => {
		const problems = problemsFor(step);
		expect(problems.length).toBeGreaterThan(0);
		expect(problems.every((problem) => problem.path.startsWith("screens[0].steps[0]"))).toBe(true);
	});
});
