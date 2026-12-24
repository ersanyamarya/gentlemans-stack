/**
 * Turns a minified production stack back into original files and lines.
 *
 * Reads a stack from a file or standard input and `--maps <dir>`, the folder of one release's source maps. A frame whose
 * map is not there is printed unchanged. Nothing is fetched.
 *
 * Used by: you, by hand, with a stack copied from Grafana.
 */
import { existsSync, readFileSync } from "node:fs";
import { SourceMap } from "node:module";
import { basename, join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const USAGE = "node scripts/observability/decode-stack.mjs --maps <dir> [stack-file]";
const HELP = {
	description: "Turns a minified production stack back into original files and lines.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Folder with the release's source maps, such as apps/todo-ui/.source-maps/1.2.0.", flag: "--maps <dir>" },
	],
	usage: USAGE,
};

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const mapsAt = args.indexOf("--maps");
const mapsDir = mapsAt === -1 ? undefined : args[mapsAt + 1];

if (!(mapsDir && existsSync(mapsDir))) {
	throw new Error(`Usage: ${USAGE}`);
}

const file = args.find((_, index) => index !== mapsAt && index !== mapsAt + 1);

// `url:line:column`, as Chrome (`at name (url:1:2)`), Firefox and Safari (`name@url:1:2`) write it.
const LOCATION = /(?<url>(?:https?:\/\/|\/)[^\s()@]+\.m?js):(?<line>\d+):(?<column>\d+)/gu;

const loaded = new Map();
const sourceMapFor = (url) => {
	// The base name only: a path in the stack must not reach outside the folder.
	const path = join(mapsDir, `${basename(url)}.map`);
	if (!loaded.has(path)) {
		loaded.set(path, existsSync(path) ? new SourceMap(JSON.parse(readFileSync(path, "utf8"))) : undefined);
	}
	return loaded.get(path);
};

const decode = (frame, url, line, column) => {
	const origin = sourceMapFor(url)?.findOrigin(Number(line), Number(column));
	return origin?.fileName ? `${origin.fileName}:${origin.lineNumber}:${origin.columnNumber}` : frame;
};

process.stdout.write(readFileSync(file ?? 0, "utf8").replace(LOCATION, decode));
