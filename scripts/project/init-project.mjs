#!/usr/bin/env node

/**
 * Turn a fresh download of the stack into your own project.
 *
 * The shared packages are installed from npm at the stack's version, under their own names (scripts/project/lib/packages.mjs).
 * Makes one of two products. The web product is the React app and signs in with Better Auth. The app product is the Flutter app
 * and its website and signs in with Firebase. The other sign-in method is removed (scripts/project/lib/identity.mjs). A web
 * product gets its own README, rules and docs from scripts/project/templates/ (`--workspace-name` renames workspaces,
 * scripts/project/lib/workspace-name.mjs; `--no-sign-in` leaves out sign-in and workspaces, scripts/project/lib/sign-in.mjs).
 * `--allow-guests` lets people use the app product without signing in (scripts/project/lib/app.mjs). The run is recorded in
 * gentlemans-stack.config.json. The copy publishes nothing to npm, so it loses the release workflow and tag check
 * (scripts/project/lib/publishing.mjs). Renames the scope, slug, display name, bundle id and repo URLs, renames the example
 * apps, installs, formats and runs `git init`. It prompts for anything not given as a flag; `--files-only` only writes the files, the same
 * ones for the same version and answers. `stack-scripts update` brings the finished project later
 * releases.
 *
 * Run it once, right after the download:
 * `npx tiged ersanyamarya/gentlemans-stack my-app && node my-app/scripts/project/init-project.mjs`
 *
 * Used by: you, once.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { appWithoutExamplePlan, guestPlan } from "./lib/app.mjs";
import { appDocsPlan, docsPlan, linkDocsToSite, readTemplates, writeTemplates } from "./lib/docs.mjs";
import { examplePlan, sharedExamplePlan } from "./lib/example.mjs";
import { IDENTITIES, identityPlan, PRODUCT_IDENTITY } from "./lib/identity.mjs";
import { installFromNpm, missingFromRegistry, publishedPackages, relinkDocs } from "./lib/packages.mjs";
import { applyPlan, mergePlans } from "./lib/plan.mjs";
import { productPlan } from "./lib/product.mjs";
import { RELEASE_DEPENDENCIES, removeReleaseFlow } from "./lib/publishing.mjs";
import { applyScripts, REMOVED_PATHS } from "./lib/scripts.mjs";
import { apiTemplates, signInPlan, toApiService } from "./lib/sign-in.mjs";
import { isStackFile, STACK_FILES } from "./lib/stack-files.mjs";
import { dropUnusedDependencies } from "./lib/unused-dependencies.mjs";
import { renameWorkspaces, WORKSPACE_NAMES } from "./lib/workspace-name.mjs";

const HELP = {
	description: "Turn a fresh download of the stack into your own project. Prompts for anything not given as a flag.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "What to make: web (default, React app) or app (Flutter app and website).", flag: "--product <p>" },
		{ description: "App product only: people can use the app without signing in.", flag: "--allow-guests" },
		{ description: "kebab-case project slug (default: the folder name).", flag: "--slug <s>" },
		{ description: "npm scope without @ (default: the slug).", flag: "--scope <s>" },
		{ description: "Display name (default: Title Case of the slug).", flag: "--name <n>" },
		{ description: "Reverse-domain bundle id prefix, e.g. com.acme.", flag: "--org-id <id>" },
		{ description: "GitHub owner/name, or 'none' to keep the stack's URLs.", flag: "--repo <o/n>" },
		{ description: "What the product calls workspaces: workspace (default), team or space.", flag: "--workspace-name <w>" },
		{ description: "No sign-in and no workspaces: the web app and one service of its own.", flag: "--no-sign-in" },
		{ description: "Delete the todo example. The apps stay, without todos.", flag: "--drop-example" },
		{ description: "No pnpm install, pnpm fix or mobile rename; text and folder rename only.", flag: "--skip-install" },
		{
			description:
				"Only write the files, the same for the same version and answers: needs --slug, implies --yes, --skip-install and --keep-git.",
			flag: "--files-only",
		},
		{ description: "Also run pnpm typecheck at the end.", flag: "--verify" },
		{ description: "Delete an existing .git even when its origin is not the stack's, then git init.", flag: "--reset-git" },
		{ description: "Keep an existing .git as it is.", flag: "--keep-git" },
		{ description: "Take defaults for anything not given; never prompt.", flag: "--yes" },
		{ description: "Print the plan and write nothing.", flag: "--dry-run" },
		{ description: "Project root (default: the folder this script lives in).", flag: "--root <dir>" },
	],
	usage:
		"node scripts/project/init-project.mjs [--slug <s>] [--scope <s>] [--name <n>] [--org-id <id>] [--repo <o/n>] [--product <web|app>] [--allow-guests] [--workspace-name <workspace|team|space>] [--no-sign-in] [--yes]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

// `--flag value` and `--flag=value`.
const flag = (option) => {
	const joined = args.find((arg) => arg.startsWith(`${option}=`));
	if (joined) {
		return joined.slice(option.length + 1);
	}
	return args.includes(option) ? args[args.indexOf(option) + 1] : undefined;
};
const has = (option) => args.includes(option);
const root = resolve(flag("--root") ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const dryRun = has("--dry-run");
const dropExample = has("--drop-example");
// Writes the files and nothing else, so two runs of a version with the same answers can be compared file by file.
const filesOnly = has("--files-only");
const skipInstall = filesOnly || has("--skip-install");
const yes = filesOnly || has("--yes");

const PRODUCTS = ["web", "app"];
const KEBAB = /^[a-z][a-z0-9-]*$/u;
const ORG_ID = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/u;
const REPO = /^[\w.-]+\/[\w.-]+$/u;
const APPLE_TEAM = /^\s*DEVELOPMENT_TEAM = .*\n/gmu;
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
	"pnpm exec stack-scripts check-bundle-size todo-ui",
	"services/todo-service ",
	"apps/todo-ui ",
];
const TSCONFIG_DOCS_REF = /\s*\{\s*"path":\s*"\.\/apps\/docs"\s*\},?/u;
const README_SITE_SENTENCE = / ?The same Markdown builds the documentation site[^\n]*/u;
// The share card under the README's title lives in apps/docs, which init removes.
const README_SHARE_CARD = /^\[!\[[^\n]*apps\/docs\/public\/og-image\.png\)\]\([^\n]*\)\n\n/mu;
const README_CREDIT = /^[^\n]* is made by \[?Sanyam Arya[^\n]*\n\n?/mu;
const DOCS_SITE_ADDRESS = /^The static site at [^\n]*apps\/docs[^\n]*\n/mu;
const BACKLOG_SITE_LINK = / See \[apps\/docs\][^\n]*?\)\.?/u;
const TEMPLATE_SITE_SENTENCE = / Front matter belongs only on a page listed in `apps\/docs\/site-pages\.json`\./u;
const NON_WORD = /[^A-Za-z0-9]+(?<letter>.)?/gu;
const MAX_BUFFER = 268_435_456;
// Never rewritten: this script, whose rule table holds the old names, and its lists.
const SKIP_FILES = [
	/^scripts\/project\/(?:init-project|lib\/example|lib\/identity|lib\/product|lib\/scripts)\.mjs$/u,
	/^\.trail\/cache\//u,
];
const SKIP_DIRS = new Set([".git", ".nx", "node_modules", "dist", ".dart_tool", "coverage", "out-tsc", "test-results"]);

const fail = (message) => {
	console.error(message);
	process.exit(1);
};
// For a failure after the first write: the script has changed the files and removed itself, so it cannot be run again.
const HALF_DONE = "The project is half made and cannot be finished: delete this folder, fix the cause and start again.";

if (!existsSync(join(root, "package.json"))) {
	fail(`No package.json in ${root}.`);
}
const rootPackage = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const oldScope = /^@(?<scope>[^/]+)\//u.exec(rootPackage.name)?.[1];
if (!oldScope) {
	fail(`Root package.json name "${rootPackage.name}" has no @scope/ prefix; cannot detect the current scope.`);
}

// Answers: flag first, then a prompt (TTY), then the default (--yes). Anything else is an error.
const interactive = process.stdin.isTTY && !yes;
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
	// A preview writes nothing, so it takes the defaults and the plan shows them.
	if ((yes || dryRun) && fallback !== undefined) {
		return fallback;
	}
	return fail(`${option} is required when there is no terminal to ask in (or pass --yes for defaults).`);
};

const product = await answer("--product", `Product (${PRODUCTS.join(" or ")})`, "web");
if (!PRODUCTS.includes(product)) {
	fail(`--product must be ${PRODUCTS.join(" or ")}, got "${product}".`);
}
// The one default that comes from outside the answers.
if (filesOnly && flag("--slug") === undefined) {
	fail("--files-only needs --slug: the folder name must not change what is written.");
}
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
const isWeb = product === "web";
// The product decides the sign-in, so it is never asked. The flag only says it again.
const identity = flag("--identity") ?? PRODUCT_IDENTITY[product];
// Optional, as is the next: a run without a terminal keeps the default.
const signIn = !(
	has("--no-sign-in") ||
	(rl && isWeb && (await rl.question("Sign-in and workspaces (yes or no) [yes]: ")).trim().toLowerCase().startsWith("n"))
);
const allowGuests =
	has("--allow-guests") ||
	Boolean(
		rl &&
			!isWeb &&
			(await rl.question("Can people use the app without signing in (yes or no) [no]: ")).trim().toLowerCase().startsWith("y")
	);
const workspaceName =
	flag("--workspace-name") ??
	(rl && signIn && isWeb
		? (await rl.question(`What are workspaces called (${WORKSPACE_NAMES.join(", ")}) [${WORKSPACE_NAMES[0]}]: `)).trim() ||
			WORKSPACE_NAMES[0]
		: WORKSPACE_NAMES[0]);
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
if (!IDENTITIES.includes(identity)) {
	fail(`--identity must be ${IDENTITIES.join(" or ")}, got "${identity}".`);
}
if (!WORKSPACE_NAMES.includes(workspaceName)) {
	fail(`--workspace-name must be ${WORKSPACE_NAMES.join(", ")}, got "${workspaceName}".`);
}
if (identity !== PRODUCT_IDENTITY[product]) {
	fail(`The ${product} product signs in with ${PRODUCT_IDENTITY[product]}, so --identity ${identity} is not possible.`);
}
// The app product's app is Flutter, whose texts this does not rename, and it needs sign-in.
if (!isWeb && (workspaceName !== WORKSPACE_NAMES[0] || !signIn)) {
	fail("--workspace-name and --no-sign-in are for the web product.");
}
if (isWeb && has("--allow-guests")) {
	fail("--allow-guests is for the app product.");
}
if (!signIn && flag("--workspace-name") !== undefined) {
	fail("--no-sign-in leaves out workspaces, so --workspace-name has nothing to name.");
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

// Checked before anything is written, the git history included.
// Read here: the templates go with `scripts/`, and the list of website pages with `apps/docs`.
const templates = isWeb ? readTemplates(root) : [];
const sitePages = isWeb ? JSON.parse(readFileSync(join(root, "apps/docs/site-pages.json"), "utf8")) : [];
// Without the example and without sign-in, the one service is written from templates.
const apiService = !signIn && dropExample ? apiTemplates(root) : undefined;
let plan;
try {
	// Without sign-in, its list takes the example's place: most of what that one edits is gone or replaced.
	const examplePlans = dropExample ? [examplePlan] : [];
	const webPlans = () => [productPlan, docsPlan(root), ...(signIn ? examplePlans : [signInPlan({ dropExample, root })])];
	// The app product keeps the Flutter app, the site and the docs that describe them.
	const appPlans = () => [
		appDocsPlan(),
		guestPlan(allowGuests),
		...(dropExample ? [sharedExamplePlan, appWithoutExamplePlan(root)] : []),
	];
	plan = mergePlans(identityPlan(identity), ...(isWeb ? webPlans() : appPlans()));
	applyPlan({ plan, root, write: false });
	applyScripts({ removed: plan.paths, root, write: false });
} catch (error) {
	fail(error.message);
}
// Tests and checks of the stack itself, which a project made from it cannot pass.
/** What the stack's README and rules say about the public skill, for the project that keeps those two files. */
const README_SKILL = /^With a coding agent, install the stack's skill[\s\S]*?^To work on the stack itself:\n\n/mu;
const AGENTS_SKILL = /^- \*\*The public skill\*\*.*\n(?: {2}.*\n)*/mu;
/** Only the eval plugin of the stack loads the public skill, so a new project's plugin names no folder for it. */
const PLUGIN_SKILLS = /^\s*"skills": \["\.\/public-skills"\],\n/mu;
// A file the plan writes anew is in `paths` too, and is still rewritten like any other.
const isRemovedForIdentity = (file) =>
	isStackFile(file) || (!(file in plan.files) && plan.paths.some((path) => file === path || file.startsWith(`${path}/`)));

const DOCS_DIR = "apps/docs";
// The link checks stay: `tools/stack-scripts` publishes them, and the docs-site generator runs them.
const DOCS_FILES = [".github/workflows/docs.yml"];

const hasMobile = existsSync(join(root, "apps/todo-mobile")) && !plan.paths.includes("apps/todo-mobile");
const hasWeb = existsSync(join(root, "apps/todo-ui")) && !plan.paths.includes("apps/todo-ui");
const renameMobile = hasMobile && !skipInstall;
const hasSite = existsSync(join(root, "apps/todo-site")) && !plan.paths.includes("apps/todo-site");
const webName = `${slug}-web-app`;
const mobileName = `${slug}-mobile`;
const siteName = `${slug}-site`;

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
const oldOrgId = JSON.parse(readFileSync(join(root, "gentlemans-stack.config.json"), "utf8")).orgId;
// Read now, while they still carry the publish tag. Their names stay as they are: the project installs them from npm.
const published = publishedPackages(root).filter(({ dir }) => !plan.paths.includes(dir));
const publishedNames = new Set(published.map((pkg) => pkg.name));
for (const packageName of publishedNames) {
	rules.set(packageName, packageName);
}
if (oldRepo) {
	rules.set(oldRepo, repo === "none" ? oldRepo : repo);
	// CODEOWNERS names the owner on its own.
	if (repo !== "none") {
		rules.set(`@${oldRepo.split("/")[0]}`, `@${repo.split("/")[0]}`);
		rules.set(`\`${oldRepo.split("/")[0]}\``, `\`${repo.split("/")[0]}\``);
	}
}
rules.set(`@${oldScope}`, `@${scope}`);
// The example app's id is the stack owner's organisation ID and this word. No project may keep either.
rules.set(oldOrgId, orgId);
rules.set(oldScope.replaceAll("-", ""), slug.replaceAll("-", ""));
rules.set(oldScope.replaceAll("-", "_"), slug.replaceAll("-", "_"));
rules.set(oldScope, slug);
// The installed @gentlemans-stack/scripts reads the config by this name, so it keeps it.
rules.set("gentlemans-stack.config.json", "gentlemans-stack.config.json");
// The same name inside a test's regex.
rules.set("gentlemans-stack\\.config\\.json", "gentlemans-stack\\.config\\.json");
// The stack's own web address: renaming only its first part would point the new project at someone else's domain.
rules.set(`${oldScope}.sanyamarya.com`, `${slug}.example.com`);
rules.set("GentlemansStack", pascal);
rules.set("Gentleman's Stack", name);
rules.set("Gentleman's stack", name);
if (hasWeb) {
	rules.set("todo-ui", webName);
}
if (renameMobile) {
	rules.set("todo-mobile", mobileName);
}
if (hasSite) {
	rules.set("todo-site", siteName);
}

const escapeRegex = (text) => text.replace(REGEX_CHARS, "\\$&");
const pattern = new RegExp(
	[...rules.keys()]
		.sort((a, b) => b.length - a.length)
		// A published name is kept only where it ends, so `email` does not also keep `email-templates`.
		.map((key) => (publishedNames.has(key) ? `${escapeRegex(key)}(?![a-z0-9-])` : escapeRegex(key)))
		.join("|"),
	"gu"
);
const counts = new Map();
// What the leftover report does not count as an old name.
const publishedImport = new RegExp(
	[...publishedNames].map((packageName) => `${escapeRegex(packageName)}(?![a-z0-9-])`).join("|") || "(?!)",
	"gu"
);
// The generator specs build their own example projects, under more spellings than the rules cover.
const GENERATOR_SPEC = /^tools\/nx-plugin\/.*\.spec\.js$/u;
const APP_NAMES = new Set(["todo-ui", "todo-mobile", "todo-site"]);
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
if (hasWeb) {
	pathRules.push(["todo-ui", webName]);
}
if (hasSite) {
	pathRules.push(["todo-site", siteName]);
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
		const next =
			entry.name === "gentlemans-stack.config.json"
				? entry.name
				: pathRules.reduce((current, [from, to]) => current.replaceAll(from, to), entry.name);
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
						// The apps stay; lib/example.mjs and lib/app.mjs take the todo parts out of them.
						.filter((entry) => entry.isDirectory() && entry.name.startsWith("todo-") && !APP_NAMES.has(entry.name))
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
	for (const file of eligible().filter(
		(f) => !(docsRemoved(f) || isRemovedForIdentity(f) || exampleDirs.some((dir) => f.startsWith(`${dir}/`)))
	)) {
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
		const stale = lines.findIndex((line) => LEFTOVER.test(line.replace(publishedImport, "")));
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
	if (filesOnly || has("--keep-git")) {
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

/** Editor launch entries that start a project which is gone. */
const dropLaunchers = (names) => {
	for (const path of [".claude/launch.json", ".vscode/launch.json"]) {
		editText(path, (text) => {
			const launch = JSON.parse(text);
			const kept = launch.configurations.filter((entry) => !names.some((target) => JSON.stringify(entry).includes(target)));
			return kept.length === launch.configurations.length
				? text
				: `${JSON.stringify({ ...launch, configurations: kept }, null, 2)}\n`;
		});
	}
};

const removeDocsSite = () => {
	if (!existsSync(join(root, DOCS_DIR))) {
		return { candidates: [], deleted: [], edited: [] };
	}
	const docsPackage = readJson(`${DOCS_DIR}/package.json`);
	const candidates = [...Object.keys(docsPackage.dependencies ?? {}), ...Object.keys(docsPackage.devDependencies ?? {})];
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
		return `${JSON.stringify(pkg, null, 2)}\n`;
	});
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
	dropLaunchers(["apps/docs", "docs:dev"]);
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
	return { candidates, deleted, edited };
};

// ---- docs that describe the todo example, so docs-lint passes after --drop-example.
const removeExampleDocs = () => {
	editText(".github/workflows/deploy-cloud-run.yml", (text) => text.replace("default: todo-service", "default: iam-service"));
	// The rest is the app product's: a web product's own pages are written from templates, and these are gone by now.
	editText("README.md", (readme) =>
		dropLines(readme, (line) => EXAMPLE_README_LINES.some((start) => line.startsWith(start)))
			.replace(EXAMPLE_INTRO, "")
			.replace(EXAMPLE_PROVIDER, "")
			.replace(EXAMPLE_LAYOUT, ": ")
			.replace("the Todo chain instead", "the workspace chain instead")
			.replace("Open `http://localhost:4200`, sign up, and create a workspace and a todo. ", "")
			.replace(EXAMPLE_E2E_PASSWORD, "")
			.replace("; todo-ui signs in against it", "")
			.replace("A click in todo-ui", "A click in a web app")
			.replace("for todo-ui,", "for a web app,")
	);
	// A link into a folder that is gone becomes its name.
	editText("docs/backlog.md", (backlog) =>
		dropSection(backlog, "## todo-mobile follow-ups").replace(EXAMPLE_LINK, (link, folder) =>
			existsSync(join(root, folder)) ? link : folder
		)
	);
};

const workspaceRename = (files, write) =>
	renameWorkspaces({ dropExample, files, keep: [name, orgId, repo, scope, slug], name: workspaceName, root, write });

const step = (message) => console.log(`\n==> ${message}`);
const warnings = [];
if (skipInstall && hasMobile) {
	warnings.push(
		`apps/todo-mobile keeps its name. Later: pnpm nx g @${oldScope}/nx-plugin:mobile-app-rename todo-mobile --newName=${mobileName} --orgId=${orgId}`
	);
}

if (dryRun) {
	const { changed, docsRefs, exampleRefs, leftovers } = scan();
	// On the files as they are now: the names before the rename, without what the run deletes.
	const workspaces = workspaceRename(
		eligible().filter(
			(file) =>
				!(
					file.startsWith(`${DOCS_DIR}/`) ||
					isRemovedForIdentity(file) ||
					[...exampleDirs, ...REMOVED_PATHS, ...published.map((pkg) => pkg.dir)].some(
						(path) => file === path || file.startsWith(`${path}/`)
					)
				)
		),
		false
	);
	console.log(
		JSON.stringify(
			{
				changedFiles: changed.length,
				docsSite: { refs: { count: docsRefs.length, sample: docsRefs.slice(0, 10) }, remove: [DOCS_DIR, ...DOCS_FILES] },
				dryRun: true,
				exampleRefs: { count: exampleRefs.length, sample: exampleRefs.slice(0, 10) },
				git: gitMode(),
				fromNpm: [...publishedNames],
				identity: { name: identity, remove: plan.paths },
				...(isWeb ? {} : { allowGuests }),
				signIn,
				leftovers: { count: leftovers.length, sample: leftovers.slice(0, 10) },
				replacements: Object.fromEntries([...counts].sort((a, b) => b[1] - a[1])),
				rules: Object.fromEntries(rules),
				scripts: { remove: REMOVED_PATHS },
				warnings,
				workspaceName: { name: workspaceName, ...workspaces },
			},
			null,
			2
		)
	);
	process.exit(0);
}

const { version } = rootPackage;
// Before anything is written: a project that cannot install is worse than none.
const missing = skipInstall ? [] : missingFromRegistry(published, version);
if (missing.length > 0) {
	fail(`The npm registry has no ${version} of ${missing.join(", ")}. Use a released version of the stack. Nothing was changed.`);
}
const git = gitMode();
if (git === "reset") {
	step("Removing the existing .git and starting fresh");
	rmSync(join(root, ".git"), { force: true, recursive: true });
}
if (git === "init" || git === "reset") {
	step("git init");
	run("git", ["init", "-q"]);
} else if (!filesOnly && existsSync(join(root, ".git"))) {
	warnings.push("Kept the existing .git. Pass --reset-git to delete it and start fresh.");
}
// `mobile-app` reads it for every new app.
if (editText("gentlemans-stack.config.json", (text) => `${JSON.stringify({ ...JSON.parse(text), orgId }, null, 2)}\n`)) {
	step(`New mobile apps use the organisation ID ${orgId}`);
}
// Signing with someone else's Apple team fails, so Xcode asks for the user's own.
for (const platform of ["ios", "macos"]) {
	editText(`apps/todo-mobile/${platform}/Runner.xcodeproj/project.pbxproj`, (text) => text.replace(APPLE_TEAM, ""));
}
step("Removing the stack's own docs site");
const docsSite = removeDocsSite();
step(`Keeping ${identity} sign-in`);
const identityChanges = applyPlan({ plan, root });
// After the identity, which may have removed a package.
step(`Using the stack's published packages from npm, at ${version}`);
const fromNpm = installFromNpm({ packages: published, root, version });
step("Removing the npm release workflow and the release tag check");
removeReleaseFlow(root);
step("Calling the shared scripts from @gentlemans-stack/scripts");
const scriptChanges = applyScripts({ removed: plan.paths, root });
if (apiService) {
	step("Making api-service, the project's one service");
	toApiService({ root, templates: apiService });
}
// Last, so the text edits above still find the paths they replace.
relinkDocs(root, fromNpm.packages);
editText("README.md", (text) => text.replace(README_SKILL, ""));
editText("AGENTS.md", (text) => text.replace(AGENTS_SKILL, ""));
editText(".claude/.claude-plugin/plugin.json", (text) => text.replace(PLUGIN_SKILLS, ""));
for (const file of STACK_FILES) {
	rmSync(join(root, file), { force: true, recursive: true });
}
const unused = dropUnusedDependencies({
	candidates: [...docsSite.candidates, ...plan.candidates, ...RELEASE_DEPENDENCIES],
	files: listFiles(),
	root,
});
if (!skipInstall) {
	// Removed dependencies leave the lockfile out of sync and pnpm re-resolves: versions can differ from
	// the stack's lockfile (a pruned lockfile fails pnpm's patch-hash check, so it is not edited by hand).
	step("pnpm install (first pass, the generators need it)");
	if (run("pnpm", ["install", "--no-frozen-lockfile"]).status !== 0) {
		fail(`pnpm install failed. ${HALF_DONE}`);
	}
	warnings.push("pnpm re-resolved after dependencies were removed, so some versions can differ from the stack's lockfile.");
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
		fail(`mobile-app-rename failed. ${HALF_DONE}`);
	}
}
// Without the rename nothing else updates pubspec.lock after the identity's packages were removed.
if (hasMobile && !(renameMobile || skipInstall) && available("flutter")) {
	run("flutter", ["pub", "get"], { cwd: join(root, "apps/todo-mobile") });
}
for (const dir of exampleDirs) {
	rmSync(join(root, dir), { force: true, recursive: true });
}
if (!isWeb) {
	dropLaunchers(["todo-ui"]);
}
if (!signIn) {
	dropLaunchers(["iam-service"]);
} else if (dropExample) {
	dropLaunchers(["todo-service"]);
	removeExampleDocs();
}

step("Rewriting names");
const { changed, docsRefs, exampleRefs, leftovers } = scan();
for (const { after, file } of changed) {
	writeFileSync(join(root, file), after);
}
// The generator that renames the app also moves this folder; without it the package line alone would change.
const kotlin = "apps/todo-mobile/android/app/src/main/kotlin";
const oldKotlin = join(root, kotlin, ...oldOrgId.split("."));
if (existsSync(oldKotlin) && oldOrgId !== orgId) {
	const moved = join(root, "apps/todo-mobile/.kotlin-move");
	renameSync(oldKotlin, moved);
	rmSync(join(root, kotlin), { force: true, recursive: true });
	mkdirSync(join(root, kotlin, ...orgId.split(".").slice(0, -1)), { recursive: true });
	renameSync(moved, join(root, kotlin, ...orgId.split(".")));
}
const renamed = [];
renamePaths("", renamed);

if (isWeb) {
	step("Writing the project's own README, rules and docs");
	writeTemplates({ dropExample, root, signIn, templates, values: { name, scope, version, web: webName } });
	linkDocsToSite({ files: eligible(), pages: sitePages, root });
}
if (workspaceName !== WORKSPACE_NAMES[0]) {
	step(`Calling workspaces "${workspaceName}"`);
}
// After the templates, which speak of workspaces too.
const workspaces = workspaceRename(eligible(), true);
// MIT asks for the notice to stay with the stack's code. The name leaves `LICENSE` free for the project's own, and is set
// after the rename, which would otherwise change it.
if (existsSync(join(root, "LICENSE"))) {
	renameSync(join(root, "LICENSE"), join(root, "LICENSE-gentlemans-stack"));
}
// Without a repository of its own the file would ask the stack's owner to review the project.
if (repo === "none") {
	rmSync(join(root, ".github/CODEOWNERS"), { force: true });
}
// What a later run needs to do the same again, beside the names the shared scripts read.
editText("gentlemans-stack.config.json", (text) => {
	const answers = {
		dropExample,
		identity,
		name,
		orgId,
		repo,
		scope,
		signIn,
		slug,
		workspaceName,
		...(isWeb ? {} : { allowGuests }),
	};
	const config = { ...JSON.parse(text), answers, product, stackVersion: version };
	return `${JSON.stringify(Object.fromEntries(Object.entries(config).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`;
});

let fixed = "skipped";
let docsLint = "skipped";
let typecheck = "skipped";
if (!skipInstall) {
	// The lockfile was rewritten with the names, so this must not re-resolve: a fresh resolve picks older versions.
	step("pnpm install --frozen-lockfile (second pass, new names)");
	if (run("pnpm", ["install", "--frozen-lockfile"]).status !== 0) {
		fail(`pnpm install --frozen-lockfile failed: the renamed lockfile no longer matches the manifests. ${HALF_DONE}`);
	}
	// Deleted projects leave TypeScript references and script pages behind; `verify` fails on both.
	step("pnpm nx sync");
	run("pnpm", ["nx", "sync"]);
	if (renameMobile && available("flutter")) {
		step("Sorting and formatting the Dart files for the new package name");
		run("dart", ["fix", "--apply", "--code=directives_ordering"], { cwd: join(root, "apps", mobileName) });
		// The new name and, without the example, the removed lines change where lines wrap.
		run("dart", ["format", "lib", "test", "integration_test", "test_driver", "tool"], { cwd: join(root, "apps", mobileName) });
	}
	step("pnpm fix");
	fixed = run("pnpm", ["fix"]).status === 0 ? "ok" : "failed";
}
// docs-lint comes from the installed package.
if (!skipInstall) {
	step("docs-lint");
	docsLint = run("pnpm", ["exec", "stack-scripts", "docs-lint"]).status === 0 ? "ok" : "failed";
}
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
				deleted: [...docsSite.deleted, ...unused.deleted],
				edited: [...new Set([...docsSite.edited, ...unused.edited])],
				refs: { count: docsRefs.length, sample: docsRefs.slice(0, 10) },
			},
			droppedExample: exampleDirs,
			identity: { deleted: identityChanges.deleted, edited: identityChanges.edited, name: identity },
			exampleRefs: { count: exampleRefs.length, sample: exampleRefs.slice(0, 10) },
			leftovers: { count: leftovers.length, sample: leftovers.slice(0, 10) },
			scripts: scriptChanges,
			renamed: { count: renamed.length, sample: renamed.slice(0, 10) },
			warnings,
			workspaceName: { name: workspaceName, ...workspaces },
		},
		null,
		2
	)
);
const app = renameMobile ? mobileName : "todo-mobile";
const FIREBASE_APP = `
  pnpm nx run ${app}:run-web -- --dart-define=AUTH_EMULATOR=true
Before real users, connect your Firebase project:
  pnpm nx run ${app}:firebase-setup -- --project <your-project-id> --support-email <address>
Git ignores the files with its real values. Teammates run the same command; CI that builds a release writes them from secrets
(apps/${app}/README.md, "Setup"). The website reads its own apps/${hasSite ? siteName : "todo-site"}/.env: copy .env.example there.`;
const NEXT = {
	"better-auth": `
  cp .env.example .env     # set IAM_SERVICE_AUTH_SECRET to a random string of at least 32 characters
  pnpm infra:up
  pnpm nx serve iam-service   # then ${dropExample ? "" : "todo-service, then: "}pnpm nx dev ${webName}`,
	firebase: `
  cp .env.example .env     # set IAM_SERVICE_AUTH_SECRET to a random string of at least 32 characters
  pnpm infra:up
  pnpm infra:firebase         # the Auth emulator, in its own terminal
  pnpm nx serve iam-service   # then ${dropExample ? "" : "todo-service, then"}${FIREBASE_APP}`,
};
const NO_SIGN_IN = `
  cp .env.example .env
  pnpm infra:up
  pnpm nx serve ${dropExample ? "api-service" : "todo-service"}   # then: pnpm nx dev ${webName}`;
console.log(`
Next:${signIn ? NEXT[identity] : NO_SIGN_IN}
${isWeb ? "The logo is" : "The README and the logo are"} still the stack's; replace ${isWeb ? "it" : "them"} when you are ready (the logo: redraw docs/brand/mark.svg, then pnpm brand).`);
