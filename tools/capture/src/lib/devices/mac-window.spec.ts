import { describe, expect, it, vi } from "vitest";
import { captureWindow, keepInFront, resizeWindow, windowId } from "./mac-window.ts";
import type { ProgramRunner } from "./program.ts";

const ACCESSIBILITY_MESSAGE =
	/^Could not resize the window\. Allow Accessibility for .+ in System Settings > Privacy & Security\.$/u;

describe("windowId", () => {
	it("returns the number osascript printed for the app's window", () => {
		const run: ProgramRunner = (command, args) => {
			expect(command).toBe("osascript");
			expect(args.slice(0, 2)).toEqual(["-l", "JavaScript"]);
			expect(args[3]).toContain('kCGWindowOwnerName === "Todo"');
			return { status: 0, stderr: "", stdout: "4242\n" };
		};
		expect(windowId("Todo", run)).toBe(4242);
	});

	it("is undefined when the app has no window, or osascript fails", () => {
		expect(windowId("Todo", () => ({ status: 0, stderr: "", stdout: "\n" }))).toBeUndefined();
		expect(windowId("Todo", () => ({ status: 1, stderr: "denied", stdout: "" }))).toBeUndefined();
	});
});

describe("resizeWindow", () => {
	it("sets the window to the size it is given, in points", () => {
		const scripts: string[] = [];
		const run: ProgramRunner = (_command, args) => {
			scripts.push(args[3] ?? "");
			return { status: 0, stderr: "", stdout: "" };
		};
		expect(resizeWindow("Todo", [1440, 900], run)).toBeUndefined();
		expect(scripts[0]).toContain("set size of window 1 to {1440, 900}");
		expect(scripts[0]).toContain('process "Todo"');
	});

	it("reports the Accessibility permission when the resize fails", () => {
		const message = resizeWindow("Todo", [1440, 900], () => ({ status: 1, stderr: "not allowed", stdout: "" }));
		expect(message).toMatch(ACCESSIBILITY_MESSAGE);
	});
});

describe("captureWindow", () => {
	it("grabs the window by id, without shadow or sound", () => {
		let seen: readonly string[] = [];
		const run: ProgramRunner = (command, args) => {
			seen = [command, ...args];
			return { status: 0, stderr: "", stdout: "" };
		};
		expect(captureWindow(7, "/tmp/x.png", run)).toBeUndefined();
		expect(seen).toEqual(["screencapture", "-l", "7", "-o", "-x", "/tmp/x.png"]);
	});

	it("returns the error text, or the reason the program could not start", () => {
		expect(captureWindow(7, "/tmp/x.png", () => ({ status: 1, stderr: "could not create image\n", stdout: "" }))).toBe(
			"could not create image"
		);
		expect(captureWindow(7, "/tmp/x.png", () => ({ error: "spawn ENOENT", status: null, stderr: "", stdout: "" }))).toBe(
			"spawn ENOENT"
		);
		expect(captureWindow(7, "/tmp/x.png", () => ({ status: 1, stderr: "", stdout: "" }))).toBe("screencapture failed");
	});
});

describe("keeping the app in front", () => {
	it("activates it on every tick until released", () => {
		vi.useFakeTimers();
		const calls: string[] = [];
		const release = keepInFront("My App", (_command, args) => {
			calls.push(args.at(-1) ?? "");
			return { status: 0, stderr: "", stdout: "" };
		});
		vi.advanceTimersByTime(2000);
		release();
		vi.advanceTimersByTime(2000);
		vi.useRealTimers();
		expect(calls).toHaveLength(2);
		expect(calls[0]).toContain('set frontmost of process "My App" to true');
	});
});
