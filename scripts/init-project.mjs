#!/usr/bin/env node
// Turn a fresh download of the stack into your own project: rename the scope, slug, display name, bundle id, docs domain
// and repo URLs, rename the two example apps, install, format and `git init`.
//   npx tiged ersanyamarya/gentlemans-stack my-app && node my-app/scripts/init-project.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "./lib/help.mjs";

const HELP = {
	description:
		"Turn a fresh download of the stack into your own project. Prompts for anything not given as a flag. Standalone projects only: renaming the scope ends sync-from-stack updates.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "kebab-case project slug (default: the folder name).", flag: "--slug <s>" },
		{ description: "npm scope without @ (default: the slug).", flag: "--scope <s>" },
		{ description: "Display name (default: Title Case of the slug).", flag: "--name <n>" },
		{ description: "Reverse-domain bundle id prefix, e.g. com.acme.", flag: "--org-id <id>" },
		{ description: "Docs domain, or 'none' to drop the deploy CNAME flag.", flag: "--domain <d>" },
		{ description: "GitHub owner/name, or 'none' to keep the stack's URLs.", flag: "--repo <o/n>" },
		{ description: "Delete the todo example projects instead of renaming the apps.", flag: "--drop-example" },
		{ description: "Leave the Flutter app unrenamed (no mobile-app-rename).", flag: "--skip-mobile" },
		{ description: "No pnpm install, pnpm fix or mobile rename; text and folder rename only.", flag: "--skip-install" },
		{ description: "Also run pnpm typecheck at the end.", flag: "--verify" },
		{ description: "Take defaults for anything not given; never prompt.", flag: "--yes" },
		{ description: "Print the plan and write nothing.", flag: "--dry-run" },
		{ description: "Project root (default: the folder this script lives in).", flag: "--root <dir>" },
	],
	usage:
		"node scripts/init-project.mjs [--slug <s>] [--scope <s>] [--name <n>] [--org-id <id>] [--domain <d>] [--repo <o/n>] [--yes]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const flag = (option) => (args.includes(option) ? args[args.indexOf(option) + 1] : undefined);
const has = (option) => args.includes(option);
const root = resolve(flag("--root") ?? join(dirname(fileURLToPath(import.meta.url)), ".."));
const dryRun = has("--dry-run");
const dropExample = has("--drop-example");
const skipInstall = has("--skip-install");
const skipMobile = has("--skip-mobile") || skipInstall;

const KEBAB = /^[a-z][a-z0-9-]*$/;
const ORG_ID = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/;
const REPO = /^[\w.-]+\/[\w.-]+$/;
const REGEX_CHARS = /[.*+?^${}()|[\]\\]/g;
const LEFTOVER = /gentlemans?[-_ ']?stack|sanyamarya|ersanyamarya/i;
const CNAME_FLAG = /--cname ([\w.-]+)/;
const NON_WORD = /[^A-Za-z0-9]+(.)?/g;
const MAX_BUFFER = 268_435_456;
// Never rewritten: this script (its rule table holds the old names) and the skill that wraps it.
const SKIP_FILES = [/^scripts\/init-project\.mjs$/, /^\.claude\/skills\/setup-project\//, /^\.trail\/cache\//];
const SKIP_DIRS = new Set([".git", ".nx", "node_modules", "dist", ".dart_tool", "coverage", "out-tsc", "test-results"]);

const fail = (message) => {
	console.error(message);
	process.exit(1);
};

if (!existsSync(join(root, "package.json"))) {
	fail(`No package.json in ${root}.`);
}
const rootPackage = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const oldScope = /^@([^/]+)\//.exec(rootPackage.name)?.[1];
if (!oldScope) {
	fail(`Root package.json name "${rootPackage.name}" has no @scope/ prefix; cannot detect the current scope.`);
}
const oldDomain = CNAME_FLAG.exec(rootPackage.scripts?.["docs:deploy"] ?? "")?.[1];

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
		.replaceAll(/[^a-z0-9-]+/g, "-")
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
const domain = await answer("--domain", "Docs domain ('none' to skip)", "none");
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

const hasMobile = existsSync(join(root, "apps/todo-mobile"));
const hasWeb = existsSync(join(root, "apps/todo-ui"));
const renameMobile = hasMobile && !dropExample && !skipMobile;
const webName = `${slug}-web-app`;
const mobileName = `${slug}-mobile`;

const pascal = name.replace(NON_WORD, (_, char) => (char ? char.toUpperCase() : "")).replace(/^./, (char) => char.toUpperCase());

// Old text -> new text, one regex pass, longest first, so a replacement is never rewritten again.
// An identity entry protects text the user chose to keep (`--repo none`, `--domain none`).
const detectRepo = () => {
	const pattern = new RegExp(`github\\.com/[A-Za-z0-9_.-]+/${oldScope}`);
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
}
if (oldDomain) {
	rules.set(` --cname ${oldDomain}`, domain === "none" ? "" : ` --cname ${domain}`);
	rules.set(oldDomain, domain === "none" ? oldDomain : domain);
}
rules.set(`@${oldScope}`, `@${scope}`);
if (renameMobile || !hasMobile || dropExample) {
	rules.set(`com.${oldScope.replaceAll("-", "")}`, orgId);
}
rules.set(oldScope.replaceAll("-", "_"), slug.replaceAll("-", "_"));
rules.set(oldScope, slug);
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
	"g"
);
const counts = new Map();
const rewrite = (text) =>
	text.replace(pattern, (hit) => {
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
	const exampleRe = exampleNames.length > 0 ? new RegExp(exampleNames.map(escapeRegex).join("|")) : undefined;
	const exampleRefs = [];
	for (const file of eligible().filter((f) => !exampleDirs.some((dir) => f.startsWith(`${dir}/`)))) {
		const buffer = readFileSync(join(root, file));
		if (buffer.includes(0)) {
			continue;
		}
		const before = buffer.toString("utf8");
		const after = rewrite(before);
		if (after !== before) {
			changed.push({ after, file });
		}
		const lines = after.split("\n");
		const stale = lines.findIndex((line) => LEFTOVER.test(line));
		if (stale !== -1) {
			leftovers.push(`${file}:${stale + 1}  ${lines[stale].trim().slice(0, 100)}`);
		}
		const ref = exampleRe ? lines.findIndex((line) => exampleRe.test(line)) : -1;
		if (ref !== -1) {
			exampleRefs.push(`${file}:${ref + 1}  ${lines[ref].trim().slice(0, 100)}`);
		}
	}
	return { changed, exampleRefs, leftovers };
};

const step = (message) => console.log(`\n==> ${message}`);
const warnings = [];
if (skipMobile && hasMobile && !dropExample) {
	warnings.push(
		`apps/todo-mobile keeps its name and bundle id. Later: pnpm nx g @${scope}/nx-plugin:mobile-app-rename todo-mobile --newName=${mobileName} --orgId=${orgId}`
	);
}
if (domain === "none") {
	warnings.push("Docs deploy has no CNAME now; set `base` in apps/docs/vite.config.mts for a project-pages URL.");
}

if (dryRun) {
	const { changed, exampleRefs, leftovers } = scan();
	console.log(
		JSON.stringify(
			{
				changedFiles: changed.length,
				dryRun: true,
				exampleRefs: { count: exampleRefs.length, sample: exampleRefs.slice(0, 10) },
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

if (!existsSync(join(root, ".git"))) {
	step("git init");
	run("git", ["init", "-q"]);
}
if (!skipInstall) {
	step("pnpm install (first pass, the generators need it)");
	if (run("pnpm", ["install"]).status !== 0) {
		fail("pnpm install failed; fix that, then run this script again.");
	}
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

step("Rewriting names");
const { changed, exampleRefs, leftovers } = scan();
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
	step("pnpm fix");
	fixed = run("pnpm", ["fix"]).status === 0 ? "ok" : "failed";
}
step("docs-lint");
docsLint = run("node", ["scripts/docs-lint.mjs"]).status === 0 ? "ok" : "failed";
if (has("--verify") && !skipInstall) {
	step("pnpm typecheck");
	typecheck = run("pnpm", ["typecheck"]).status === 0 ? "ok" : "failed";
}

console.log(
	JSON.stringify(
		{
			changedFiles: changed.length,
			checks: { docsLint, fix: fixed, typecheck },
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
The README and the logos still describe the stack; replace them when you are ready.`);
