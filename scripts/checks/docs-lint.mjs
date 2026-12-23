/**
 * Check that the docs keep the shared shape.
 *
 * Checks the required headings in order (`docs/DOC_TEMPLATE.md`), that relative links resolve, and that the `pnpm` and `node`
 * commands the docs mention still exist. Pages listed in an `apps/<app>/site-pages.json` also need frontmatter with `title` and
 * `description`, and every item heading in `docs/backlog.md` must end in `(built)`, `(planned)` or `(not started)`.
 *
 * Reads the AI instructions too (`AGENTS.md`, `CLAUDE.md` and `.claude/skills`): the repo paths they name must exist, and each
 * skill needs valid frontmatter and a trigger case in `.claude/evals`.
 *
 * Used by: the pre-commit hook when markdown is staged, the `verify` job on pull requests, and the Docs workflow.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Check the shared doc shape from DOC_TEMPLATE.md: required headings in order, relative links that resolve, and pnpm/node commands that still exist. Pages listed in any apps/*/site-pages.json also need frontmatter with title and description (and a status of draft or verified when present), and every item heading in docs/backlog.md must end in (built), (planned) or (not started). In AGENTS.md, CLAUDE.md and .claude/skills, repo paths must exist, and each skill needs valid frontmatter and a trigger case in .claude/evals.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/checks/docs-lint.mjs [root]",
};

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const root = resolve(args.find((arg) => !arg.startsWith("-")) ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));

// Package READMEs live beside a package.json; apps under apps/ get the H1 check only.
const SKIP_DIRS = new Set([
	"node_modules",
	"dist",
	"dist-npm",
	"out-tsc",
	"build",
	"coverage",
	"ios",
	"android",
	"macos",
	"linux",
	"windows",
	"web",
	"graft",
	".trail",
]);

const REQUIRED = {
	agents: { sections: ["Implementation principles", "Architecture", "Conventions", "Keeping the docs current"] },
	app: { sections: [] },
	backlog: { sections: [] },
	learnings: { h1: "Learnings", sections: [] },
	package: { sections: ["API"] },
	page: { sections: [] },
	principles: { sections: [] },
	instructions: { sections: [] },
	readme: { sections: ["Requirements", "Getting started", "Commands", "Project layout"] },
	stack: { sections: [] },
};

// The pages of docs/ that go on a docs site, one list per app (apps/<name>/site-pages.json), shared with its source.config.ts.
const SITE_PAGES_FILE = "site-pages.json";
const STATUSES = new Set(["draft", "verified"]);
const NOT_PLANNED = "Not planned";
const BUILT = "Built";

const FENCE = /^\s*(?<marker>```|~~~)(?<language>.*)$/u;
const SHELL_LANG = /^(?:bash|sh|shell|zsh|)$/u;
const TRAILING_COMMENT = /\s+#\s.*$/u;
const PNPM_OR_NODE_COMMAND = /^(?:pnpm|node)\s/u;
const HEADING = /^(?<hashes>#{1,6})\s+(?<text>.*\S)\s*$/u;
const MARKDOWN_LINK = /\]\((?<target>[^)\s]+)\)/gu;
const INLINE_COMMAND = /`(?<command>(?:pnpm|node) [^`]+)`/gu;
const WHITESPACE = /\s+/u;
const INLINE_PATH = /`(?<path>\.?[\w@-]+(?:\/[\w.@-]+)+)\/?`/gu;
const PLACEHOLDER = /[<>{}$|]/u;
const EXTERNAL_LINK = /^(?:https?:|mailto:|#|<)/u;
const LINK_PATH_END = /[#?]/u;
const FRONTMATTER = /^---\r?\n(?<body>[\s\S]*?)\r?\n---(?:\r?\n|$)/u;
const FRONTMATTER_FIELD = /^(?<key>[A-Za-z][\w-]*):\s*(?<value>.*)$/u;
const QUOTED = /^(?<quote>["'])(?<text>.*)\k<quote>$/u;
const STATUS_MARKER = /\s\((?<marker>built|planned|not started)\)$/u;
// YAML reads a second `: ` in an unquoted value as a nested key, and strict readers then reject the whole block.
const UNQUOTED_COLON = /^description:\s*[^"'\s>|].*:\s/mu;
const MAX_SKILL_DESCRIPTION = 1024;
const LEARNING_DATE = /^(?<date>\d{4}-\d{2}-\d{2}) — \S/u;

const walk = (dir, depth = 0, found = []) => {
	if (depth > 5) {
		return found;
	}
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.isDirectory()) {
			if (!(SKIP_DIRS.has(entry.name) || entry.name.startsWith("."))) {
				walk(join(dir, entry.name), depth + 1, found);
			}
		} else if (entry.name === "README.md") {
			found.push(join(dir, entry.name));
		}
	}
	return found;
};

const files = new Map();
const addIfExists = (file, kind) => existsSync(file) && files.set(file, kind);

addIfExists(join(root, "AGENTS.md"), "agents");
addIfExists(join(root, "README.md"), "readme");
addIfExists(join(root, "docs/principles.md"), "principles");
addIfExists(join(root, "docs/stack.md"), "stack");
addIfExists(join(root, "docs/backlog.md"), "backlog");
addIfExists(join(root, "docs/learnings.md"), "learnings");

addIfExists(join(root, "CLAUDE.md"), "instructions");

// A linked folder is one developer's own skill, not the repo's, and isDirectory() is false for it.
const skillsDir = join(root, ".claude/skills");
const skills = existsSync(skillsDir)
	? readdirSync(skillsDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
	: [];
for (const skill of skills) {
	for (const name of readdirSync(join(skillsDir, skill), { recursive: true })) {
		if (name.endsWith(".md")) {
			files.set(join(skillsDir, skill, name), "instructions");
		}
	}
}

for (const file of walk(root)) {
	const dir = dirname(file);
	if (dir === root || !existsSync(join(dir, "package.json"))) {
		continue;
	}
	files.set(file, relative(root, dir).split(sep)[0] === "apps" ? "app" : "package");
}

// Headings, links and commands outside fenced code blocks; commands inside fenced blocks.
const scan = (text) => {
	const headings = [];
	const links = [];
	const commands = [];
	const paths = [];
	let inFence = false;
	let fenceLang = "";
	text.split("\n").forEach((line, index) => {
		const lineNo = index + 1;
		const fence = line.match(FENCE);
		if (fence) {
			inFence = !inFence;
			fenceLang = inFence ? fence[2].trim() : "";
			return;
		}
		if (inFence) {
			if (SHELL_LANG.test(fenceLang)) {
				const command = line.trim().replace(TRAILING_COMMENT, "");
				if (PNPM_OR_NODE_COMMAND.test(command)) {
					commands.push({ command, line: lineNo });
				}
			}
			return;
		}
		const heading = line.match(HEADING);
		if (heading) {
			headings.push({ level: heading[1].length, line: lineNo, text: heading[2] });
		}
		links.push(...Array.from(line.matchAll(MARKDOWN_LINK), (match) => ({ line: lineNo, target: match[1] })));
		commands.push(...Array.from(line.matchAll(INLINE_COMMAND), (match) => ({ command: match[1], line: lineNo })));
		paths.push(...Array.from(line.matchAll(INLINE_PATH), (match) => ({ line: lineNo, path: match[1] })));
	});
	return { commands, headings, links, paths };
};

const failures = [];
const fail = (file, line, message) => failures.push(`${relative(root, file)}${line ? `:${line}` : ""}  ${message}`);

const rootPackage = existsSync(join(root, "package.json")) ? JSON.parse(readFileSync(join(root, "package.json"), "utf8")) : {};
const scripts = new Set(Object.keys(rootPackage.scripts ?? {}));
const projectTargets = new Map();
const targetsOf = (project) => {
	if (!projectTargets.has(project)) {
		try {
			const out = execFileSync("pnpm", ["nx", "show", "project", project, "--json"], {
				cwd: root,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
			});
			projectTargets.set(project, new Set(Object.keys(JSON.parse(out).targets ?? {})));
		} catch {
			projectTargets.set(project, null);
		}
	}
	return projectTargets.get(project);
};

const sitePages = new Set();
const appsDir = join(root, "apps");
const sitePagesFiles = existsSync(appsDir)
	? readdirSync(appsDir)
			.map((app) => join(appsDir, app, SITE_PAGES_FILE))
			.filter((file) => existsSync(file))
	: [];
for (const sitePagesFile of sitePagesFiles) {
	for (const name of JSON.parse(readFileSync(sitePagesFile, "utf8"))) {
		const file = join(root, "docs", name);
		if (existsSync(file)) {
			sitePages.add(file);
			if (!files.has(file)) {
				files.set(file, "page");
			}
		} else {
			fail(sitePagesFile, 0, `listed page \`docs/${name}\` does not exist`);
		}
	}
}

const isPlaceholder = (text) => PLACEHOLDER.test(text);

const checkRootScript = (file, line, script) => {
	if (!(isPlaceholder(script) || scripts.has(script))) {
		fail(file, line, `unknown root script \`pnpm run ${script}\``);
	}
};

const checkNxTarget = (file, line, spec) => {
	if (isPlaceholder(spec)) {
		return;
	}
	const [project, ...targetParts] = spec.split(":");
	const target = targetParts.join(":");
	const targets = targetsOf(project);
	if (targets === null) {
		fail(file, line, `unknown Nx project \`${project}\``);
	} else if (target && !targets.has(target)) {
		fail(file, line, `project \`${project}\` has no target \`${target}\``);
	}
};

const checkNodeScript = (file, line, script) => {
	const skipped = script.startsWith("-") || script.startsWith("../") || isPlaceholder(script);
	if (!(skipped || existsSync(join(root, script)))) {
		fail(file, line, `missing script \`${script}\``);
	}
};

const checkCommand = (file, { command, line }) => {
	const [bin, first, second, third] = command.split(WHITESPACE);
	if (bin === "pnpm" && first === "run" && second) {
		checkRootScript(file, line, second);
	} else if (bin === "pnpm" && first === "nx" && second === "run" && third) {
		checkNxTarget(file, line, third);
	} else if (bin === "node" && first) {
		checkNodeScript(file, line, first);
	}
};

const checkLink = (file, { line, target }) => {
	if (EXTERNAL_LINK.test(target)) {
		return;
	}
	const [path] = target.split(LINK_PATH_END);
	if (!path) {
		return;
	}
	if (!existsSync(resolve(dirname(file), path))) {
		fail(file, line, `broken link \`${target}\``);
	}
};

// A path git ignores, such as a cache, exists on one machine and not on the next. The second form matches folder-only rules.
const isIgnored = (path) => spawnSync("git", ["check-ignore", path, `${path}/`], { cwd: root }).status === 0;

// Only paths that start in one of the repo's own folders: `application/json` and `user/repo` are not paths.
const checkPath = (file, { line, path }) => {
	if (existsSync(join(root, path.split("/")[0])) && !existsSync(join(root, path)) && !isIgnored(path)) {
		fail(file, line, `missing path \`${path}\``);
	}
};

const checkSections = (file, headings, kind) => {
	const rules = REQUIRED[kind];
	if (rules.h1 && !headings.some((h) => h.level === 1 && h.text === rules.h1)) {
		fail(file, 0, `missing \`# ${rules.h1}\``);
	}
	if (!headings.some((h) => h.level === 1)) {
		fail(file, 0, "missing H1 title");
	}
	const h2 = headings.filter((h) => h.level === 2);
	let last = -1;
	for (const section of rules.sections) {
		const index = h2.findIndex((h) => h.text === section);
		if (index === -1) {
			fail(file, 0, `missing \`## ${section}\``);
		} else if (index < last) {
			fail(file, h2[index].line, `\`## ${section}\` is out of order`);
		} else {
			last = index;
		}
	}
};

const checkLearnings = (file, headings) => {
	let previous = null;
	for (const heading of headings.filter((h) => h.level === 2)) {
		const date = heading.text.match(LEARNING_DATE)?.[1];
		if (!date) {
			fail(file, heading.line, "entry heading must start `YYYY-MM-DD — `");
			continue;
		}
		if (previous && date > previous) {
			fail(file, heading.line, `entry ${date} is newer than the entry above it`);
		}
		previous = date;
	}
};

// Single-line `key: value` fields only, which is all the site's pages use.
const frontmatterOf = (text) => {
	const block = text.match(FRONTMATTER);
	if (!block) {
		return null;
	}
	const fields = {};
	for (const line of block[1].split("\n")) {
		const field = line.match(FRONTMATTER_FIELD);
		if (field) {
			fields[field[1]] = field[2].trim().replace(QUOTED, "$2");
		}
	}
	return fields;
};

const checkFrontmatter = (file, text) => {
	const fields = frontmatterOf(text);
	if (!fields) {
		fail(file, 1, "missing frontmatter with `title` and `description`");
		return;
	}
	for (const key of ["title", "description"]) {
		if (!fields[key]) {
			fail(file, 1, `frontmatter needs \`${key}\``);
		}
	}
	if ("status" in fields && !STATUSES.has(fields.status)) {
		fail(file, 1, `frontmatter \`status\` must be draft or verified, not \`${fields.status}\``);
	}
};

const checkSkill = (skill) => {
	const file = join(skillsDir, skill, "SKILL.md");
	if (!existsSync(file)) {
		fail(file, 0, "missing SKILL.md");
		return;
	}
	const text = readFileSync(file, "utf8");
	const { description = "", name } = frontmatterOf(text) ?? {};
	if (name !== skill) {
		fail(file, 1, `frontmatter \`name\` must be \`${skill}\``);
	}
	if (!description || description.length > MAX_SKILL_DESCRIPTION) {
		fail(file, 1, `frontmatter needs a \`description\` of at most ${MAX_SKILL_DESCRIPTION} characters`);
	}
	if (UNQUOTED_COLON.test(text.match(FRONTMATTER)?.[1] ?? "")) {
		fail(file, 1, "frontmatter `description` has a colon, so put it in quotes");
	}
	if (!existsSync(join(root, ".claude/evals/triggers", skill, "prompt.md"))) {
		fail(file, 0, `needs a trigger case in .claude/evals/triggers/${skill} (see .claude/evals/README.md)`);
	}
};

// An item is every `###` heading except "Not planned", and every `##` heading that has no `###` under it. Items under
// "Built" are `(built)`; no other item is.
const checkRoadmap = (file, headings) => {
	const levels = headings.filter((h) => h.level === 2 || h.level === 3);
	let inBuilt = false;
	levels.forEach((heading, index) => {
		if (heading.level === 2) {
			inBuilt = heading.text === BUILT;
		}
		const isItem = heading.level === 3 ? heading.text !== NOT_PLANNED : levels[index + 1]?.level !== 3;
		if (!isItem) {
			return;
		}
		const marker = heading.text.match(STATUS_MARKER)?.[1];
		if (!marker) {
			fail(file, heading.line, "item heading must end in `(built)`, `(planned)` or `(not started)`");
		} else if (inBuilt !== (marker === "built")) {
			fail(file, heading.line, `\`(${marker})\` is ${inBuilt ? "not allowed" : "only allowed"} under \`## ${BUILT}\``);
		}
	});
};

// learnings.md is a dated log: its commands described the repo on that date, so they are not checked.
for (const [file, kind] of files) {
	const text = readFileSync(file, "utf8");
	const { commands, headings, links, paths } = scan(text);
	checkSections(file, headings, kind);
	if (sitePages.has(file)) {
		checkFrontmatter(file, text);
	}
	if (kind === "backlog") {
		checkRoadmap(file, headings);
	}
	if (kind === "learnings") {
		checkLearnings(file, headings);
	}
	for (const link of links) {
		checkLink(file, link);
	}
	for (const command of kind === "learnings" ? [] : commands) {
		checkCommand(file, command);
	}
	for (const path of kind === "instructions" || kind === "agents" ? paths : []) {
		checkPath(file, path);
	}
}
for (const skill of skills) {
	checkSkill(skill);
}

if (failures.length > 0) {
	console.log(failures.join("\n"));
	console.log(`\ndocs-lint: ${failures.length} problem(s) in ${files.size} file(s)`);
	process.exit(1);
}

console.log(`docs-lint: ${files.size} file(s) pass`);
