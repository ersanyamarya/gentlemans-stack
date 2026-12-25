#!/usr/bin/env node

/**
 * Turn a fresh download of the stack into your own project.
 *
 * Renames the scope, slug, display name, bundle id and repo URLs, renames the two example apps (or drops them), installs,
 * formats and runs `git init`. It prompts for anything not given as a flag. For standalone projects only: renaming the scope ends
 * `sync-from-stack` updates.
 *
 * Run it once, right after the download:
 * `npx tiged ersanyamarya/gentlemans-stack my-app && node my-app/scripts/project/init-project.mjs`
 *
 * Used by: you, once, and the `setup-project` skill.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Turn a fresh download of the stack into your own project. Prompts for anything not given as a flag. Standalone projects only: renaming the scope ends sync-from-stack updates.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "kebab-case project slug (default: the folder name).", flag: "--slug <s>" },
		{ description: "npm scope without @ (default: the slug).", flag: "--scope <s>" },
		{ description: "Display name (default: Title Case of the slug).", flag: "--name <n>" },
		{ description: "Reverse-domain bundle id prefix, e.g. com.acme.", flag: "--org-id <id>" },
		{ description: "GitHub owner/name, or 'none' to keep the stack's URLs.", flag: "--repo <o/n>" },
		{ description: "Delete the todo example projects instead of renaming the apps.", flag: "--drop-example" },
		{ description: "Leave the Flutter app unrenamed (no mobile-app-rename).", flag: "--skip-mobile" },
		{ description: "No pnpm install, pnpm fix or mobile rename; text and folder rename only.", flag: "--skip-install" },
		{ description: "Also run pnpm typecheck at the end.", flag: "--verify" },
		{ description: "Delete an existing .git even when its origin is not the stack's, then git init.", flag: "--reset-git" },
		{ description: "Keep an existing .git as it is.", flag: "--keep-git" },
		{ description: "Take defaults for anything not given; never prompt.", flag: "--yes" },
		{ description: "Print the plan and write nothing.", flag: "--dry-run" },
		{ description: "Project root (default: the folder this script lives in).", flag: "--root <dir>" },
	],
	usage: "node scripts/project/init-project.mjs [--slug <s>] [--scope <s>] [--name <n>] [--org-id <id>] [--repo <o/n>] [--yes]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const flag = (option) => (args.includes(option) ? args[args.indexOf(option) + 1] : undefined);
const has = (option) => args.includes(option);
const root = resolve(flag("--root") ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const dryRun = has("--dry-run");
const dropExample = has("--drop-example");
const skipInstall = has("--skip-install");
const skipMobile = has("--skip-mobile") || skipInstall;

const KEBAB = /^[a-z][a-z0-9-]*$/u;
const ORG_ID = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/u;
const REPO = /^[\w.-]+\/[\w.-]+$/u;
const REGEX_CHARS = /[.*+?^${}()|[\]\\]/gu;
const LEFTOVER = /gentleman'?s?[-_ ]?stack|sanyamarya|ersanyamarya/iu;
const DOCS_REF = /apps\/docs|docs:(?:build|dev|deploy|check-links)|fumadocs/iu;
const DOCS_SCRIPT = /^docs:(?:build|check-links|deploy|deploy:dry|dev)$/u;
const HEADING_LINE = /^(?<hashes>#{1,6}) /u;
const TRAILING_COMMA = /,(?<closing>\s*[\]}])/gu;
// What README.md and docs/backlog.md say about the todo example, removed with --drop-example.
const EXAMPLE_INTRO = /\s*The Todo chain\n[\s\S]*?diff against\./u;
const EXAMPLE_E2E_PASSWORD = /\s*`E2E_PASSWORD`\n[\s\S]*?#tests\)\./u;
const EXAMPLE_PROVIDER = /; the todo-service README shows[\s\S]*?README\.md\)\)/u;
const EXAMPLE_LAYOUT = /: todo, /gu;
const EXAMPLE_LINK = /\[(?<app>apps\/todo-[a-z]+)\]\(\.\.\/apps\/todo-[a-z]+\/README\.md[^)]*\)/gu;
const EXAMPLE_README_LINES = [
	"pnpm nx serve todo-service",
	"pnpm nx dev todo-ui",
	"pnpm nx run todo-ui:",
	"node scripts/checks/check-bundle-size.mjs todo-ui",
	"services/todo-service ",
	"apps/todo-ui ",
	"apps/todo-mobile ",
];
const TSCONFIG_DOCS_REF = /\s*\{\s*"path":\s*"\.\/apps\/docs"\s*\},?/u;
const README_SITE_SENTENCE = / ?The same Markdown builds the documentation site[^\n]*/u;
// The share card under the README's title lives in apps/docs, which init removes.
const README_SHARE_CARD = /^\[!\[[^\n]*apps\/docs\/public\/og-image\.png\)\]\([^\n]*\)\n\n/mu;
const README_CREDIT = /^[^\n]* is made by \[?Sanyam Arya[^\n]*\n\n?/mu;
const DOCS_SITE_ADDRESS = /^The static site at [^\n]*apps\/docs[^\n]*\n/mu;
const BACKLOG_SITE_LINK = / See \[apps\/docs\][^\n]*?\)\.?/u;
const TEMPLATE_SITE_SENTENCE = / Front matter belongs only on a page listed in `apps\/docs\/site-pages\.json`\./u;
const PATCH_PATH = /patches\/[^\s'"]+/u;
const NON_WORD = /[^A-Za-z0-9]+(?<letter>.)?/gu;
const MAX_BUFFER = 268_435_456;
// Never rewritten: this script (its rule table holds the old names) and the skill that wraps it.
const SKIP_FILES = [/^scripts\/project\/init-project\.mjs$/u, /^\.claude\/skills\/setup-project\//u, /^\.trail\/cache\//u];
const SKIP_DIRS = new Set([".git", ".nx", "node_modules", "dist", ".dart_tool", "coverage", "out-tsc", "test-results"]);

const fail = (message) => {
	console.error(message);
	process.exit(1);
};

if (!existsSync(join(root, "package.json"))) {
	fail(`No package.json in ${root}.`);
}
const rootPackage = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const oldScope = /^@(?<scope>[^/]+)\//u.exec(rootPackage.name)?.[1];
if (!oldScope) {
	fail(`Root package.json name "${rootPackage.name}" has no @scope/ prefix; cannot detect the current scope.`);
}

// Answers: flag first, then a prompt (TTY), then the default (--yes). Anything else is an error.
const interactive = process.stdin.isTTY && !has("--yes");
const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : undefined;
const answer = async (option, question, fallback) => {
	const given = flag(option);
	if (given !== undefined) {
		return given;
	}
	if (rl) {
		const typed = (await rl.question(`${question}${fallback ? ` [${fallback}]` : ""}: `)).trim();
		return typed || fallback;
	}
	if (has("--yes") && fallback !== undefined) {
		return fallback;
	}
	return fail(`${option} is required when there is no terminal to ask in (or pass --yes for defaults).`);
};

const slug = await answer(
	"--slug",
	"Project slug (kebab-case)",
	basename(root)
		.toLowerCase()
		.replaceAll(/[^a-z0-9-]+/gu, "-")
);
if (!KEBAB.test(slug)) {
	fail(`--slug must be kebab-case, got "${slug}".`);
}
const scope = await answer("--scope", "npm scope (no @)", slug);
const name = await answer(
	"--name",
	"Display name",
	slug
		.split("-")
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join(" ")
);
const orgId = await answer("--org-id", "Bundle id prefix", `com.${slug.replaceAll("-", "")}`);
const repo = await answer("--repo", "GitHub owner/name ('none' to skip)", "none");
rl?.close();

if (!KEBAB.test(scope)) {
	fail(`--scope must be lowercase letters, digits and dashes, got "${scope}".`);
}
if (!ORG_ID.test(orgId)) {
	fail(`--org-id must be reverse-domain like com.acme, got "${orgId}".`);
}
if (repo !== "none" && !REPO.test(repo)) {
	fail(`--repo must be owner/name or none, got "${repo}".`);
}
if (scope === oldScope && !dropExample) {
	fail(`The scope is already "${scope}"; nothing to rename.`);
}

const run = (command, commandArgs, options = {}) =>
	spawnSync(command, commandArgs, { cwd: root, encoding: "utf8", stdio: "inherit", ...options });
const available = (command) => spawnSync(command, ["--version"], { stdio: "ignore" }).status === 0;
if (!(dryRun || skipInstall || available("pnpm"))) {
	fail("pnpm is not installed. Install it (https://pnpm.io/installation) or pass --skip-install.");
}

const listFiles = () => {
	if (existsSync(join(root, ".git"))) {
		return execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
			cwd: root,
			encoding: "utf8",
			maxBuffer: MAX_BUFFER,
		})
			.split("\0")
			.filter(Boolean);
	}
	const out = [];
	const walk = (dir) => {
		for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
			const path = dir ? `${dir}/${entry.name}` : entry.name;
			if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) {
				walk(path);
			} else if (entry.isFile()) {
				out.push(path);
			}
		}
	};
	walk("");
	return out;
};
const isRegularFile = (path) => existsSync(join(root, path)) && lstatSync(join(root, path)).isFile();
const eligible = () => listFiles().filter((file) => !SKIP_FILES.some((re) => re.test(file)) && isRegularFile(file));

const DOCS_DIR = "apps/docs";
const DOCS_FILES = [
	"scripts/checks/serve-static.mjs",
	"scripts/checks/check-built-links.mjs",
	"scripts/checks/built-links.test.mjs",
	"scripts/lib/built-links.mjs",
	".github/workflows/docs.yml",
];

const hasMobile = existsSync(join(root, "apps/todo-mobile"));
const hasWeb = existsSync(join(root, "apps/todo-ui"));
const renameMobile = hasMobile && !dropExample && !skipMobile;
const webName = `${slug}-web-app`;
const mobileName = `${slug}-mobile`;

const pascal = name.replace(NON_WORD, (_, char) => (char ? char.toUpperCase() : "")).replace(/^./u, (char) => char.toUpperCase());

// Old text -> new text, one regex pass, longest first, so a replacement is never rewritten again.
// An identity entry protects text the user chose to keep (`--repo none`).
const detectRepo = () => {
	const pattern = new RegExp(`github\\.com/[A-Za-z0-9_.-]+/${oldScope}`, "u");
	for (const file of eligible()) {
		const found = readFileSync(join(root, file), "utf8").match(pattern);
		if (found) {
			return found[0].replace("github.com/", "");
		}
	}
};
const oldRepo = detectRepo();
const rules = new Map();
if (oldRepo) {
	rules.set(oldRepo, repo === "none" ? oldRepo : repo);
	// CODEOWNERS names the owner on its own.
	if (repo !== "none") {
		rules.set(`@${oldRepo.split("/")[0]}`, `@${repo.split("/")[0]}`);
		rules.set(`\`${oldRepo.split("/")[0]}\``, `\`${repo.split("/")[0]}\``);
	}
}
rules.set(`@${oldScope}`, `@${scope}`);
if (renameMobile || !hasMobile || dropExample) {
	rules.set(`com.${oldScope.replaceAll("-", "")}`, orgId);
}
rules.set(oldScope.replaceAll("-", "_"), slug.replaceAll("-", "_"));
rules.set(oldScope, slug);
// The stack's own web address: renaming only its first part would point the new project at someone else's domain.
rules.set(`${oldScope}.sanyamarya.com`, `${slug}.example.com`);
rules.set("GentlemansStack", pascal);
rules.set("Gentleman's Stack", name);
rules.set("Gentleman's stack", name);
if (hasWeb && !dropExample) {
	rules.set("todo-ui", webName);
}
if (renameMobile) {
	rules.set("todo-mobile", mobileName);
}

const escapeRegex = (text) => text.replace(REGEX_CHARS, "\\$&");
const pattern = new RegExp(
	[...rules.keys()]
		.sort((a, b) => b.length - a.length)
		.map(escapeRegex)
		.join("|"),
	"gu"
);
const counts = new Map();
// The generator specs build their own example projects, under more spellings than the rules cover.
const GENERATOR_SPEC = /^tools\/nx-plugin\/.*\.spec\.js$/u;
const APP_NAMES = new Set(["todo-ui", "todo-mobile"]);
const rewrite = (text, file = "") =>
	text.replace(pattern, (hit) => {
		if (APP_NAMES.has(hit) && GENERATOR_SPEC.test(file)) {
			return hit;
		}
		counts.set(hit, (counts.get(hit) ?? 0) + 1);
		return rules.get(hit);
	});

// Folder and file names that still carry an old name, renamed bottom-up so a parent never moves before its children.
const pathRules = [[oldScope, slug]];
if (hasWeb && !dropExample) {
	pathRules.push(["todo-ui", webName]);
}
const renamePaths = (dir, done) => {
	for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
		const path = dir ? `${dir}/${entry.name}` : entry.name;
		if (SKIP_DIRS.has(entry.name) || entry.isSymbolicLink()) {
			continue;
		}
		if (entry.isDirectory()) {
			renamePaths(path, done);
		}
		const next = pathRules.reduce((current, [from, to]) => current.replaceAll(from, to), entry.name);
		if (next !== entry.name && !existsSync(join(root, dir, next))) {
			renameSync(join(root, path), join(root, dir ? `${dir}/${next}` : next));
			done.push(`${path} -> ${dir ? `${dir}/${next}` : next}`);
		}
	}
};

const exampleDirs = dropExample
	? ["models", "contracts", "domains", "services", "apps"].flatMap((layer) =>
			existsSync(join(root, layer))
				? readdirSync(join(root, layer), { withFileTypes: true })
						.filter((entry) => entry.isDirectory() && entry.name.startsWith("todo-"))
						.map((entry) => `${layer}/${entry.name}`)
				: []
		)
	: [];

const scan = () => {
	const changed = [];
	const leftovers = [];
	const exampleNames = exampleDirs.map((dir) => dir.split("/")[1]);
	const exampleRe = exampleNames.length > 0 ? new RegExp(exampleNames.map(escapeRegex).join("|"), "u") : undefined;
	const exampleRefs = [];
	const docsRefs = [];
	const docsRemoved = (file) => file.startsWith(`${DOCS_DIR}/`) || DOCS_FILES.includes(file);
	for (const file of eligible().filter((f) => !(docsRemoved(f) || exampleDirs.some((dir) => f.startsWith(`${dir}/`))))) {
		const buffer = readFileSync(join(root, file));
		if (buffer.includes(0)) {
			continue;
		}
		const before = buffer.toString("utf8");
		const after = rewrite(before, file);
		if (after !== before) {
			changed.push({ after, file });
		}
		const lines = after.split("\n");
		const stale = lines.findIndex((line) => LEFTOVER.test(line));
		if (stale !== -1) {
			leftovers.push(`${file}:${stale + 1}  ${lines[stale].trim().slice(0, 100)}`);
		}
		const docsRef = lines.findIndex((line) => DOCS_REF.test(line));
		if (docsRef !== -1) {
			docsRefs.push(`${file}:${docsRef + 1}  ${lines[docsRef].trim().slice(0, 100)}`);
		}
		const ref = exampleRe ? lines.findIndex((line) => exampleRe.test(line)) : -1;
		if (ref !== -1) {
			exampleRefs.push(`${file}:${ref + 1}  ${lines[ref].trim().slice(0, 100)}`);
		}
	}
	return { changed, docsRefs, exampleRefs, leftovers };
};

// ---- git: start fresh. A clone of the stack (origin is the stack's repo) loses its history; anything else is kept.
const gitMode = () => {
	if (has("--keep-git")) {
		return "keep";
	}
	if (!existsSync(join(root, ".git"))) {
		return "init";
	}
	if (has("--reset-git")) {
		return "reset";
	}
	const origin = spawnSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" });
	return origin.status === 0 && origin.stdout.includes(`/${oldScope}`) ? "reset" : "keep";
};

// ---- the stack's own docs site is not part of a new project; `nx g docs-site` makes one back.
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const dropLines = (text, test) =>
	text
		.split("\n")
		.filter((line) => !test(line))
		.join("\n");
const dropSection = (text, startsWith) => {
	const lines = text.split("\n");
	const start = lines.findIndex((line) => line.startsWith(startsWith));
	if (start === -1) {
		return text;
	}
	const level = HEADING_LINE.exec(lines[start])?.[1].length ?? 1;
	let end = start + 1;
	while (end < lines.length) {
		const depth = HEADING_LINE.exec(lines[end])?.[1].length;
		if (depth !== undefined && depth <= level) {
			break;
		}
		end += 1;
	}
	return [...lines.slice(0, start), ...lines.slice(end)].join("\n");
};
const editText = (path, edit) => {
	if (!existsSync(join(root, path))) {
		return false;
	}
	const before = readFileSync(join(root, path), "utf8");
	const after = edit(before);
	if (after === before) {
		return false;
	}
	writeFileSync(join(root, path), after);
	return true;
};

const removeDocsSite = () => {
	if (!existsSync(join(root, DOCS_DIR))) {
		return { deleted: [], edited: [] };
	}
	const docsPackage = readJson(`${DOCS_DIR}/package.json`);
	const candidates = new Set([...Object.keys(docsPackage.dependencies ?? {}), ...Object.keys(docsPackage.devDependencies ?? {})]);
	const others = listFiles()
		.filter(
			(f) => f !== "package.json" && f.endsWith("/package.json") && !f.startsWith(`${DOCS_DIR}/`) && !f.includes("node_modules")
		)
		.map((f) => readJson(f));
	const usedElsewhere = (dep) =>
		others.some((pkg) => [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies].some((group) => group && dep in group));
	const dropped = [...candidates].filter((dep) => !usedElsewhere(dep));

	const deleted = [DOCS_DIR, ...DOCS_FILES.filter((f) => existsSync(join(root, f)))];
	for (const path of deleted) {
		rmSync(join(root, path), { force: true, recursive: true });
	}
	const edited = [];
	const touch = (path, edit) => {
		if (editText(path, edit)) {
			edited.push(path);
		}
	};
	touch("package.json", (text) => {
		const pkg = JSON.parse(text);
		for (const key of Object.keys(pkg.scripts ?? {}).filter((script) => DOCS_SCRIPT.test(script))) {
			delete pkg.scripts[key];
		}
		for (const group of [pkg.dependencies, pkg.devDependencies]) {
			for (const dep of dropped) {
				delete group?.[dep];
			}
		}
		return `${JSON.stringify(pkg, null, 2)}\n`;
	});
	touch("pnpm-workspace.yaml", (text) => {
		// `<dep>@<version>: patches/<file>` entries: an unused patch makes pnpm refuse to install, so the patch goes too.
		const dropEntry = (line) =>
			dropped.some(
				(dep) =>
					new RegExp(`^\\s+['"]?${escapeRegex(dep)}(@[^'":]*)?['"]?:\\s`, "u").test(line) ||
					new RegExp(`^\\s*- ['"]?${escapeRegex(dep)}@`, "u").test(line)
			);
		for (const line of text.split("\n").filter((entry) => dropEntry(entry) && entry.includes("patches/"))) {
			const patch = PATCH_PATH.exec(line)?.[0];
			if (patch) {
				rmSync(join(root, patch), { force: true });
				deleted.push(patch);
			}
		}
		return dropLines(text, dropEntry);
	});
	touch(".fallowrc.json", (text) =>
		dropLines(text, (line) => dropped.some((dep) => line.trim() === `"${dep}",` || line.trim() === `"${dep}"`)).replace(
			TRAILING_COMMA,
			"$1"
		)
	);
	touch("tsconfig.json", (text) => text.replace(TSCONFIG_DOCS_REF, "").replace(TRAILING_COMMA, "$1"));
	touch("biome.jsonc", (text) => dropLines(text, (line) => line.includes('"!apps/docs/.source"')));
	touch(".gitignore", (text) => {
		const lines = text.split("\n");
		const start = lines.findIndex((line) => line.startsWith("# Fumadocs MDX generated collections"));
		if (start === -1) {
			return text;
		}
		let end = start + 1;
		while (end < lines.length && lines[end].trim() !== "") {
			end += 1;
		}
		return [...lines.slice(0, start), ...lines.slice(end + 1)].join("\n");
	});
	touch("AGENTS.md", (text) => dropLines(text, (line) => line.startsWith("pnpm docs:build ")));
	touch("README.md", (text) => text.replace(README_SITE_SENTENCE, "").replace(README_SHARE_CARD, "").replace(README_CREDIT, ""));
	touch("docs/DOC_TEMPLATE.md", (text) => text.replace(TEMPLATE_SITE_SENTENCE, ""));
	touch("docs/backlog.md", (text) =>
		dropSection(
			dropLines(text, (line) => line.startsWith("- A workflow that builds the docs site"))
				.replace(DOCS_SITE_ADDRESS, "")
				.replace(BACKLOG_SITE_LINK, ""),
			"### Docs site follow-ups"
		)
	);
	touch("docs/learnings.md", (text) => dropSection(text, "## 2026-11-30 — Static docs site"));
	touch("docs/stack.md", (text) =>
		dropLines(text, (line) => line.startsWith("| Docs | [Fumadocs]") || line === "- [Fumadocs](stack-tooling.md#fumadocs)").replace(
			", images and Fumadocs.",
			" and images."
		)
	);
	touch("docs/stack-tooling.md", (text) =>
		dropSection(text, "## Docs").replace(", one image tool and Fumadocs.", " and one image tool.")
	);
	return { deleted, edited };
};

// ---- docs that describe the todo example, so docs-lint passes after --drop-example.
const removeExampleDocs = () => {
	editText("README.md", (text) =>
		dropLines(text, (line) => EXAMPLE_README_LINES.some((start) => line.startsWith(start)))
			.replace(EXAMPLE_INTRO, "")
			.replace("Open `http://localhost:4200`, sign up, and create a workspace and a todo. ", "")
			.replace(EXAMPLE_E2E_PASSWORD, "")
			.replace(EXAMPLE_PROVIDER, "")
			.replace(EXAMPLE_LAYOUT, ": ")
			.replace("; todo-ui signs in against it", "")
			.replace("the Todo chain instead", "the workspace chain instead")
			.replace("A click in todo-ui", "A click in a web app")
			.replace("for todo-ui,", "for a web app,")
	);
	editText("docs/backlog.md", (text) => dropSection(text, "## todo-mobile follow-ups").replace(EXAMPLE_LINK, "$<app>"));
};

const step = (message) => console.log(`\n==> ${message}`);
const warnings = [];
if (skipMobile && hasMobile && !dropExample) {
	warnings.push(
		`apps/todo-mobile keeps its name and bundle id. Later: pnpm nx g @${scope}/nx-plugin:mobile-app-rename todo-mobile --newName=${mobileName} --orgId=${orgId}`
	);
}

if (dryRun) {
	const { changed, docsRefs, exampleRefs, leftovers } = scan();
	console.log(
		JSON.stringify(
			{
				changedFiles: changed.length,
				docsSite: { refs: { count: docsRefs.length, sample: docsRefs.slice(0, 10) }, remove: [DOCS_DIR, ...DOCS_FILES] },
				dryRun: true,
				exampleRefs: { count: exampleRefs.length, sample: exampleRefs.slice(0, 10) },
				git: gitMode(),
				leftovers: { count: leftovers.length, sample: leftovers.slice(0, 10) },
				replacements: Object.fromEntries([...counts].sort((a, b) => b[1] - a[1])),
				rules: Object.fromEntries(rules),
				warnings,
			},
			null,
			2
		)
	);
	process.exit(0);
}

const git = gitMode();
if (git === "reset") {
	step("Removing the existing .git and starting fresh");
	rmSync(join(root, ".git"), { force: true, recursive: true });
}
if (git === "init" || git === "reset") {
	step("git init");
	run("git", ["init", "-q"]);
} else if (existsSync(join(root, ".git"))) {
	warnings.push("Kept the existing .git. Pass --reset-git to delete it and start fresh.");
}
step("Removing the stack's own docs site");
const docsSite = removeDocsSite();
if (!skipInstall) {
	// The docs site's dependencies are gone, so the lockfile is out of sync and pnpm re-resolves: versions can differ from
	// the stack's lockfile (a pruned lockfile fails pnpm's patch-hash check, so it is not edited by hand).
	step("pnpm install (first pass, the generators need it)");
	if (run("pnpm", ["install", "--no-frozen-lockfile"]).status !== 0) {
		fail("pnpm install failed; fix that, then run this script again.");
	}
	warnings.push("pnpm re-resolved after the docs site was removed, so some versions can differ from the stack's lockfile.");
}
if (renameMobile) {
	step(`Renaming the Flutter app to ${mobileName}`);
	const flutter = available("flutter");
	const generator = [
		"nx",
		"g",
		`@${oldScope}/nx-plugin:mobile-app-rename`,
		"todo-mobile",
		`--newName=${mobileName}`,
		`--orgId=${orgId}`,
		`--appName=${name}`,
	];
	if (!flutter) {
		generator.push("--skipFlutter");
		warnings.push(`Flutter is not installed: run flutter pub get in apps/${mobileName} later.`);
	}
	if (run("pnpm", generator).status !== 0) {
		fail("mobile-app-rename failed; nothing else was changed. Fix it, or pass --skip-mobile.");
	}
}
for (const dir of exampleDirs) {
	rmSync(join(root, dir), { force: true, recursive: true });
}
if (dropExample) {
	removeExampleDocs();
}

step("Rewriting names");
const { changed, docsRefs, exampleRefs, leftovers } = scan();
for (const { after, file } of changed) {
	writeFileSync(join(root, file), after);
}
const renamed = [];
renamePaths("", renamed);

let fixed = "skipped";
let docsLint = "skipped";
let typecheck = "skipped";
if (!skipInstall) {
	// The lockfile was rewritten with the names, so this must not re-resolve: a fresh resolve picks older versions.
	step("pnpm install --frozen-lockfile (second pass, new names)");
	if (run("pnpm", ["install", "--frozen-lockfile"]).status !== 0) {
		fail("pnpm install --frozen-lockfile failed: the renamed lockfile no longer matches the manifests. Nothing was committed.");
	}
	// Deleted projects leave TypeScript references and script pages behind; `verify` fails on both.
	step("pnpm nx sync");
	run("pnpm", ["nx", "sync"]);
	run("node", ["scripts/checks/scripts-doc.mjs", "--write"]);
	if (renameMobile && available("flutter")) {
		step("Sorting the Flutter imports for the new package name");
		run("dart", ["fix", "--apply", "--code=directives_ordering"], { cwd: join(root, "apps", mobileName) });
	}
	step("pnpm fix");
	fixed = run("pnpm", ["fix"]).status === 0 ? "ok" : "failed";
}
step("docs-lint");
docsLint = run("node", ["scripts/checks/docs-lint.mjs"]).status === 0 ? "ok" : "failed";
if (has("--verify") && !skipInstall) {
	step("pnpm typecheck");
	typecheck = run("pnpm", ["typecheck"]).status === 0 ? "ok" : "failed";
}

console.log(
	JSON.stringify(
		{
			changedFiles: changed.length,
			checks: { docsLint, fix: fixed, typecheck },
			docsSite: {
				deleted: docsSite.deleted,
				edited: docsSite.edited,
				refs: { count: docsRefs.length, sample: docsRefs.slice(0, 10) },
			},
			droppedExample: exampleDirs,
			exampleRefs: { count: exampleRefs.length, sample: exampleRefs.slice(0, 10) },
			leftovers: { count: leftovers.length, sample: leftovers.slice(0, 10) },
			renamed: { count: renamed.length, sample: renamed.slice(0, 10) },
			warnings,
		},
		null,
		2
	)
);
console.log(`
Next:
  cp .env.example .env     # set IAM_SERVICE_AUTH_SECRET to a random string of at least 32 characters
  pnpm infra:up
  pnpm nx serve iam-service   # then todo-service, then: pnpm nx dev ${dropExample ? "<your-web-app>" : webName}
The README and the logo still describe the stack; replace them when you are ready (the logo: redraw docs/brand/mark.svg, then pnpm brand).`);
