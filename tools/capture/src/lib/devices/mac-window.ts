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
 * Moves the window to a fixed place and sets its size, in points. Returns the message to show when that fails: a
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
			set position of window 1 to {40, 40}
			set size of window 1 to {${width}, ${height}}
		end tell`,
	]);
	return result.status === 0
		? undefined
		: `Could not resize the window. Allow Accessibility for ${terminalName()} in System Settings > Privacy & Security.`;
};

/** One window by id, no shadow, no sound. Returns the error text on failure. */
export const captureWindow = (id: number, target: string, run: ProgramRunner = runProgram): string | undefined => {
	const result = run("screencapture", ["-l", String(id), "-o", "-x", target]);
	if (result.status === 0) {
		return undefined;
	}
	return result.error ?? (result.stderr.trim() || "screencapture failed");
};
