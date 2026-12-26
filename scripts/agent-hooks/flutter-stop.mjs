/**
 * Claude Code Stop hook that tidies the Flutter code an agent just changed.
 *
 * Finds the Flutter apps under `apps/` with uncommitted `.dart` changes, runs `dart format` and `dart fix` on the changed files
 * only, then `flutter analyze` for that app. It never blocks the agent: problems are printed to stderr.
 *
 * Used by: the Stop hook in `.claude/settings.json`.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";

const HELP = {
	description:
		"Claude Code Stop hook. Finds the Flutter apps with uncommitted .dart changes, runs dart format and dart fix on the changed files only, then flutter analyze for the app. Never blocks the agent: problems are printed to stderr.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/agent-hooks/flutter-stop.mjs",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const root = findProjectRoot(process.env.CLAUDE_PROJECT_DIR);

const capture = (command, args, cwd) => spawnSync(command, args, { cwd, encoding: "utf8" });

const changedDartFiles = () => {
	const status = capture("git", ["status", "--porcelain", "--untracked-files=all"], root);
	if (status.status !== 0) {
		return [];
	}
	return status.stdout
		.split("\n")
		.map((line) => line.slice(3).split(" -> ").pop())
		.filter((path) => path?.endsWith(".dart"))
		.map((path) => join(root, path));
};

/** Nearest ancestor directory that holds a pubspec.yaml, or undefined when the file is outside any Flutter app. */
const appRootOf = (file) => {
	for (let dir = dirname(file); dir.startsWith(root); dir = dirname(dir)) {
		if (existsSync(join(dir, "pubspec.yaml"))) {
			return dir;
		}
		if (dir === root) {
			break;
		}
	}
};

const filesByApp = new Map();
for (const file of changedDartFiles()) {
	const app = appRootOf(file);
	if (app && existsSync(file)) {
		filesByApp.set(app, [...(filesByApp.get(app) ?? []), file]);
	}
}

// Only the files this session changed are formatted and fixed, so unrelated files stay untouched. `dart fix` takes one path.
for (const [app, files] of filesByApp) {
	const steps = [
		["dart", ["format", ...files]],
		...files.map((file) => ["dart", ["fix", "--apply", file]]),
		["flutter", ["analyze", "--suppress-analytics"]],
	];
	for (const [command, args] of steps) {
		const result = capture(command, args, app);
		if (result.error) {
			process.stderr.write(`${command} is not available; skipped Flutter checks for ${app}\n`);
			break;
		}
		if (result.status !== 0) {
			process.stderr.write(`${command} ${args[0]} reported problems in ${app}:\n${result.stdout}${result.stderr}\n`);
		}
	}
}
