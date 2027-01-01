/**
 * Build `docs/scripts.md`, the docs page that lists every script, from the comment at the top of each script.
 *
 * The first paragraph of the comment is the summary, a final `Used by:` paragraph says who runs the script, and the usage line
 * comes from the script's `usage:` help text. Without `--write` it only checks: it fails when the page is out of date, when a
 * runnable script has no header comment, or when a script sits outside a known folder. Files in `lib/` and `*.test.mjs` are
 * not listed.
 *
 * Used by: `pnpm docs:scripts` (writes), `pnpm check:scripts-doc` (checks), `pnpm verify` and the pre-commit hook.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Build docs/scripts.md from the comment at the top of every script under scripts/. Without --write it only checks that the page is current and that every runnable script has a header comment.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Write docs/scripts.md instead of checking it.", flag: "--write" },
		{ description: "Repository root (default: this repository).", flag: "[root]" },
	],
	usage: "node scripts/checks/scripts-doc.mjs [--write] [root]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const write = args.includes("--write");
const root = resolve(args.find((arg) => !arg.startsWith("-")) ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const OUTPUT = "docs/scripts.md";

// The folders of scripts/, in the order the page lists them. A new folder is added here with a one-line description.
const GROUPS = [
	{ about: "Fail-fast checks that run in the git hooks and in CI.", dir: "checks", title: "Checks" },
	{ about: "Local development infrastructure.", dir: "infra", title: "Local infrastructure" },
	{ about: "Version bump and release readiness.", dir: "release", title: "Release" },
	{ about: "Build and run service images, and keep their dependencies in sync.", dir: "docker", title: "Docker" },
	{ about: "Deploy files for prerendered websites.", dir: "web", title: "Websites" },
	{ about: "For a project made from the stack.", dir: "project", title: "Project setup" },
	{ about: "Source maps and stacks for browser errors.", dir: "observability", title: "Error reporting" },
	{ about: "Targets of every generated Flutter app, run through Nx.", dir: "flutter", title: "Flutter" },
	{ about: "Hooks that coding agents run.", dir: "agent-hooks", title: "Agent hooks" },
];
const SHARED = "lib";

const HEADER = /^(?:#![^\n]*\n)?\s*\/\*\*(?<body>[\s\S]*?)\*\//u;
const USAGE = /usage:\s*(?<quote>["'])(?<text>(?:\\.|(?!\k<quote>)[^\\])*)\k<quote>/u;
const USED_BY = /^Used by:\s*/u;
const COMMENT_PREFIX = /^\s*\*[ ]?/u;
const PARAGRAPH_BREAK = /\n\s*\n/u;
const ESCAPED = /\\(?<char>.)/gu;
const NOT_IN_SLUG = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;
const SPACES = / /gu;
const PIPE = /\|/gu;

const errors = [];

const parseHeader = (text) => {
	const body = text.match(HEADER)?.groups.body;
	if (body === undefined) {
		return;
	}
	const paragraphs = body
		.split("\n")
		.map((line) => line.replace(COMMENT_PREFIX, "").trimEnd())
		.join("\n")
		.trim()
		.split(PARAGRAPH_BREAK);
	const usedBy = USED_BY.test(paragraphs.at(-1)) && paragraphs.length > 1 ? paragraphs.pop().replace(USED_BY, "") : undefined;
	const [summary, ...details] = paragraphs;
	return { details, summary, usedBy };
};

const usageOf = (text) => text.match(USAGE)?.groups.text.replace(ESCAPED, "$<char>");

// The id the docs site gives a heading (GitHub's slug rule), so the overview table can link to it.
const slugOf = (heading) => heading.toLowerCase().replace(NOT_IN_SLUG, "").replace(SPACES, "-");

const entry = (group, file) => {
	const path = `scripts/${group.dir}/${file}`;
	const text = readFileSync(join(root, path), "utf8");
	const header = parseHeader(text);
	if (!header) {
		errors.push(`${path}: no header comment. Start the file with a /** ... */ block (what it does, then \`Used by:\`).`);
		return { markdown: "", path, summary: "" };
	}
	const lines = [`### \`${path}\``, "", header.summary, ""];
	for (const paragraph of header.details) {
		lines.push(paragraph, "");
	}
	const usage = usageOf(text);
	if (usage) {
		lines.push("```bash", usage, "```", "");
	}
	if (header.usedBy) {
		lines.push(`**Used by:** ${header.usedBy}`, "");
	}
	return { markdown: lines.join("\n"), path, summary: header.summary };
};

const scriptsDir = join(root, "scripts");
const known = new Set([...GROUPS.map((group) => group.dir), SHARED]);
for (const dirent of readdirSync(scriptsDir, { withFileTypes: true })) {
	if (dirent.isDirectory() ? !known.has(dirent.name) : dirent.name.endsWith(".mjs")) {
		errors.push(`scripts/${dirent.name}: put scripts in a folder listed in GROUPS (scripts/checks/scripts-doc.mjs).`);
	}
}

const sections = [];
const overview = ["| Group | Script | What it does |", "| ----- | ------ | ------------ |"];
for (const group of GROUPS) {
	const dir = join(scriptsDir, group.dir);
	if (!existsSync(dir)) {
		continue;
	}
	const files = readdirSync(dir)
		.filter((name) => name.endsWith(".mjs") && !name.endsWith(".test.mjs"))
		.sort();
	if (files.length > 0) {
		const entries = files.map((file) => entry(group, file));
		sections.push(`## ${group.title}\n\n${group.about}\n\n${entries.map((item) => item.markdown).join("\n")}`);
		entries.forEach((item, index) => {
			const link = `[\`${item.path.replace(`scripts/${group.dir}/`, "")}\`](#${slugOf(`\`${item.path}\``)})`;
			overview.push(`| ${index === 0 ? group.title : ""} | ${link} | ${item.summary.replace(PIPE, "\\|")} |`);
		});
	}
}

const page = `---
title: Scripts
description: Every script under scripts/, what it does, how to run it and what calls it, built from the comment at the top of each script.
---

# Scripts

Every script under \`scripts/\` is plain Node (\`.mjs\`). Run it with \`node <path>\`, through the \`pnpm\` or Nx target named under
"Used by", or with \`--help\` to see its options. A script that changes files takes \`--dry-run\` when a dry run makes sense.

This page is generated from the comment at the top of each script. Edit that comment, then run \`pnpm docs:scripts\`;
\`pnpm verify\` fails when the page is out of date.

## All scripts

${overview.join("\n")}

${sections.join("\n")}`.replace(/\n+$/u, "\n");

const outputPath = join(root, OUTPUT);
if (write) {
	if (errors.length === 0) {
		writeFileSync(outputPath, page);
		console.log(`scripts-doc: wrote ${OUTPUT}`);
	}
} else if (errors.length === 0 && (!existsSync(outputPath) || readFileSync(outputPath, "utf8") !== page)) {
	errors.push(`${OUTPUT} is out of date. Run \`pnpm docs:scripts\`.`);
}

if (errors.length > 0) {
	for (const error of errors) {
		console.error(`scripts-doc: ${error}`);
	}
	process.exit(1);
}
if (!write) {
	console.log("scripts-doc: docs/scripts.md is current.");
}
