import type { ProgramRunner } from "./program.ts";
import { runProgram, terminalName } from "./program.ts";

/** CGWindowID of the app's main window (layer 0), or undefined when the app is not running. */
export const windowId = (processName: string, run: ProgramRunner = runProgram): number | undefined => {
	const result = run("osascript", [
		"-l",
		"JavaScript",
		"-e",
		`ObjC.import(${JSON.stringify("CoreGraphics")});
		const all = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0)));
		const w = all.find((x) => x.kCGWindowOwnerName === ${JSON.stringify(processName)} && x.kCGWindowLayer === 0 && x.kCGWindowBounds.Height > 200);
		w ? String(w.kCGWindowNumber) : ''`,
	]);
	const out = result.stdout.trim();
	return result.status === 0 && out !== "" ? Number(out) : undefined;
};

/**
 * Leaves full screen, where a resize is silently ignored, then moves the window to a fixed place and sets its size, in points. Returns the message to show when that fails: a
 * resize that fails means the picture would have the wrong size, so the caller stops (SPEC 10.1).
 */
export const resizeWindow = (
	processName: string,
	[width, height]: readonly [number, number],
	run: ProgramRunner = runProgram
): string | undefined => {
	const result = run("osascript", [
		"-l",
		"AppleScript",
		"-e",
		`tell application "System Events" to tell process ${JSON.stringify(processName)}
			set frontmost to true
			if value of attribute "AXFullScreen" of window 1 is true then
				set value of attribute "AXFullScreen" of window 1 to false
				delay 1.5
			end if
			set position of window 1 to {0, 40}
			set size of window 1 to {${width}, ${height}}
		end tell`,
	]);
	return result.status === 0
		? undefined
		: `Could not resize the window. Allow Accessibility for ${terminalName()} in System Settings > Privacy & Security.`;
};

/**
 * Brings the app to the front every second until the returned function is called. A Mac window that is hidden behind other
 * windows can stop drawing, and the harness then waits for a frame that never comes.
 */
export const keepInFront = (processName: string, run: ProgramRunner = runProgram, everyMs = 1000): (() => void) => {
	const script = `tell application "System Events" to if exists process ${JSON.stringify(processName)} then set frontmost of process ${JSON.stringify(processName)} to true`;
	const timer = setInterval(() => run("osascript", ["-l", "AppleScript", "-e", script]), everyMs);
	return () => clearInterval(timer);
};

/** One window by id, no shadow, no sound. Returns the error text on failure. */
export const captureWindow = (id: number, target: string, run: ProgramRunner = runProgram): string | undefined => {
	const result = run("screencapture", ["-l", String(id), "-o", "-x", target]);
	if (result.status === 0) {
		return undefined;
	}
	return result.error ?? (result.stderr.trim() || "screencapture failed");
};

/**
 * Moves the mouse pointer to the right edge near the bottom of the main display, below a window that is being filmed:
 * `screencapture -v` always draws the pointer. Best effort, since a pointer in a video is a blemish and not a wrong video.
 */
export const parkPointer = (run: ProgramRunner = runProgram): void => {
	run("osascript", [
		"-l",
		"JavaScript",
		"-e",
		`ObjC.import(${JSON.stringify("CoreGraphics")});
		const size = $.CGDisplayBounds($.CGMainDisplayID()).size;
		$.CGWarpMouseCursorPosition($.CGPointMake(size.width - 1, size.height - 20));`,
	]);
};
