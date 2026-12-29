/**
 * Puts captured pictures in device and window frames, on a transparent background. Needs no brand config.
 *
 * Usage: brand-assets frame <captures folder | picture.png>... [--frame=<name>] [--out=<dir>]
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { FRAMES, framePage, isFrameName, planFrames } from "./lib/frame.ts";
import { withBrowser } from "./lib/render.ts";

const USAGE = `Put captured pictures in device and window frames, on a transparent background.

Usage: brand-assets frame <captures folder | picture.png>... [options]

A captures folder is one stack-capture wrote (it has an index.json); each picture gets the frame for its kind.

Options:
  --frame=<name>        ${Object.keys(FRAMES).join(", ")}
                        Needed for picture files.
  --out=<dir>           Output folder (default: a "framed" folder beside the captures folder or the file).
  --help, -h            Show this help message.`;

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { frame: { type: "string" }, help: { short: "h", type: "boolean" }, out: { type: "string" } },
});
if (values.help) {
	console.log(USAGE);
	process.exit(0);
}
if (positionals.length === 0) {
	throw new Error(`Name a captures folder or picture files.\n\n${USAGE}`);
}
const { frame, out } = values;
if (frame !== undefined && !isFrameName(frame)) {
	throw new Error(`Unknown frame "${frame}". Use one of: ${Object.keys(FRAMES).join(", ")}.`);
}

const jobs = planFrames(positionals, { frame, out });

await withBrowser(async (render) => {
	for (const job of jobs) {
		// biome-ignore lint/performance/noAwaitInLoops: one picture at a time keeps one Chromium page and ordered output
		const page = await framePage(job);
		if (!page) {
			console.log(`skipped ${job.input}: it already has a window.`);
			continue;
		}
		fs.mkdirSync(path.dirname(job.output), { recursive: true });
		fs.writeFileSync(job.output, await render(page.html, { height: page.height, scale: 1, transparent: true, width: page.width }));
		console.log(job.output);
	}
});
