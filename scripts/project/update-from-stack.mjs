#!/usr/bin/env node

/**
 * Take later stack changes to the files a project copied from the stack, keeping the project's own edits.
 *
 * It downloads the release tags of the stack, makes the project again from the old and the new version with the answers recorded
 * in gentlemans-stack.config.json, and merges the difference (scripts/project/lib/update.mjs). The design system, the email
 * templates and iam-service are only changed when a person at a terminal chooses each one and confirms twice. It needs a clean
 * git tree and never commits. For an app product the two versions are made by a full init-project run, which renames the
 * Flutter app, so it needs Flutter.
 *
 * Used by: you, in a project made by init-project, as `stack-scripts update`.
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { projectRootOf } from "../lib/project.mjs";
import { DEFAULT_SOURCE, updateProject } from "./lib/update.mjs";

const HELP = {
	description: `Take later stack changes to your project's copied files, keeping your edits. Downloads release tags from ${DEFAULT_SOURCE} (or --source) and runs their init-project and dependencies on your machine. Needs a clean git tree and never commits; an app product needs Flutter too. The design system, the email templates and iam-service change only when you choose each one at a terminal and confirm twice.`,
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Show what would change; write nothing.", flag: "--dry-run" },
		{ description: "Version to update to, such as 1.6.0 (default: the latest release tag).", flag: "--to <version>" },
		{ description: "Apply without asking. Never changes the three owned parts.", flag: "--yes" },
		{ description: "Git URL or folder to download the stack from. Its code is run.", flag: "--source <repo>" },
	],
	usage: "node scripts/project/update-from-stack.mjs [--dry-run] [--to <version>] [--yes] [--source <repo>]",
};

// Set by coding agents in the shells they run commands in; an agent does not answer for the person.
const AGENT_VARIABLES = ["AGENT", "AI_AGENT", "CI", "CLAUDECODE", "CODEX_SANDBOX", "CURSOR_AGENT", "GEMINI_CLI", "OPENCODE"];

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const fail = (message) => {
	console.error(message);
	process.exit(1);
};

const options = { "--dry-run": false, "--source": true, "--to": true, "--yes": false };
const given = {};
for (let index = 0; index < args.length; index += 1) {
	const [option, ...joined] = args[index].split("=");
	if (!Object.hasOwn(options, option)) {
		fail(`Unknown option ${args[index]}. Run with --help.`);
	}
	if (!options[option]) {
		given[option] = true;
		continue;
	}
	if (joined.length === 0) {
		index += 1;
	}
	given[option] = joined.length > 0 ? joined.join("=") : args[index];
	if (!given[option] || given[option].startsWith("-")) {
		fail(`${option} needs a value.`);
	}
}

const yes = given["--yes"] === true;
const agent = AGENT_VARIABLES.find((name) => process.env[name]);
const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY);

const prompt = async (question) => {
	const rl = createInterface({ input: process.stdin, output: process.stdout });
	const closed = new Promise((done) => rl.once("close", () => done("")));
	try {
		return await Promise.race([rl.question(question), closed]);
	} finally {
		rl.close();
	}
};

const confirmMain = async () => {
	if (yes) {
		return true;
	}
	if (!terminal) {
		console.log("\nNo terminal to ask in; pass --yes to apply these changes.");
		return false;
	}
	return ["y", "yes"].includes((await prompt("\nApply these changes? [y/N] ")).trim().toLowerCase());
};

const source = given["--source"] ?? DEFAULT_SOURCE;
if (agent && terminal && !yes) {
	console.log(`${agent} is set, so the owned parts are not offered. Run this yourself, outside the agent, to choose them.`);
}

try {
	const { conflicts } = await updateProject({
		ask: terminal && !yes && !agent ? prompt : undefined,
		confirmMain,
		dryRun: given["--dry-run"] === true,
		log: (message) => console.log(message),
		root: projectRootOf(fileURLToPath(new URL(".", import.meta.url))),
		source: existsSync(source) ? resolve(source) : source,
		to: given["--to"]?.replace(/^v/u, ""),
	});
	process.exitCode = conflicts > 0 ? 1 : 0;
} catch (error) {
	fail(error.message);
}
