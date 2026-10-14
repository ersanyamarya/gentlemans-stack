import fs from "node:fs";
import path from "node:path";
import { CAPTURES, type Tone } from "./config.ts";

/** Where the iPhone capture of a screen lives: captures/ios/<name>.png (light) or captures/ios/dark/<name>.png. */
export const captureFile = (capture: string, tone: Tone): string =>
	path.join(CAPTURES, "ios", tone === "dark" ? "dark" : "", `${capture}.png`);

/** Both themes of a capture, or a clear error when `capture` has not been run yet. */
export const requireCaptures = (captures: readonly string[]): void => {
	const missing = captures
		.flatMap((capture) => [captureFile(capture, "light"), captureFile(capture, "dark")])
		.filter((file) => !fs.existsSync(file));
	if (missing.length > 0) {
		const list = missing.map((file) => `  - ${path.relative(CAPTURES, file)}`).join("\n");
		throw new Error(
			`Missing ${missing.length} capture(s):\n${list}\nRun \`pnpm nx run image-gen-tools:capture\` against a booted iPhone simulator first.`
		);
	}
};

export const dataUri = (file: string, mime = "image/png"): string =>
	`data:${mime};base64,${fs.readFileSync(file).toString("base64")}`;
