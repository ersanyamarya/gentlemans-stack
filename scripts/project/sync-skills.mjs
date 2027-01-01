#!/usr/bin/env node
/**
 * Copy the stack's agent skills into this project's `.claude/skills`, as `stack-scripts skills`. A lock file records what was
 * copied, so an update never overwrites a skill file the project edited, and never touches the project's own skills.
 *
 * A skill is written as `init-project` would have left it: the project's own packages under its scope, and what it does not
 * have a copy of named as the package or the website page. The Flutter skills go only to a project with a Flutter app.
 *
 * Used by: a project after it upgrades the stack's packages.
 */
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";
import { workspacePackages } from "../lib/workspace.mjs";

const LOCK = ".stack-skills.json";
const SITE_URL = "https://gentlemans-stack.sanyamarya.com";
const FLUTTER_SKILLS = /^add-(?:flutter-page|synced-record)\//u;
const STACK_NAME = /@gentlemans-stack\/(?<name>[a-z0-9-]+)/gu;
// The folders whose packages a project installs from npm instead of copying.
const PACKAGE_FOLDER = /^(?:connectors|libs|models|platforms\/[a-z]+)\/(?<name>[a-z0-9-]+)/u;
const CODE_SPAN = /`(?<code>[^`\n]+)`/gu;
const MARKDOWN_LINK = /\]\((?<target>(?!https?:|mailto:|#)[^)]+)\)/gu;
const DOCS_PAGE = /^docs\/(?<page>[a-z0-9-]+)\.md$/u;
// A page named in the text, not as a link's target.
const DOCS_MENTION = /(?<![\w/.-])docs\/(?<page>[a-z0-9-]+)\.md(?<hash>#[\w-]+)?/gu;
// `init-project` drops this line with the cloud's own skill, for a project without that sign-in.
const CLOUD_SKILL_LINE = /^- Vendor providers are tested in their platform package.*\n {2}`platforms\/gcp\/\.claude.*\n/mu;

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp({
		description: "Copy the stack's agent skills into .claude/skills. Your own skills are left alone.",
		options: [
			{ description: "Show this help message.", flag: "--help, -h" },
			{ description: "Write nothing; exit 1 when a skill file is behind or edited.", flag: "--check" },
			{ description: "List what would change; write nothing.", flag: "--dry-run" },
			{ description: "Overwrite files you edited.", flag: "--force" },
			{ description: "Leave files you edited as they are and update the rest.", flag: "--keep-edited" },
		],
		usage: "node scripts/project/sync-skills.mjs [--check | --dry-run] [--force | --keep-edited]",
	});
	process.exit(0);
}
const check = args.includes("--check");
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const keepEdited = args.includes("--keep-edited");

const source = resolve(import.meta.dirname, "../../.claude/skills");
const root = findProjectRoot();
const target = join(root, ".claude/skills");
if (source === target) {
	console.error("These are the stack's own skills; run this in a project that uses the stack.");
	process.exit(1);
}

const hashOfText = (content) => createHash("sha256").update(content).digest("hex");
const hashOf = (file) => hashOfText(readFileSync(file));

const rootManifest = join(root, "package.json");
const scope = existsSync(rootManifest) ? /^(?<scope>@[^/]+)\//u.exec(JSON.parse(readFileSync(rootManifest, "utf8")).name)?.[1] : "";
const own = workspacePackages(root);

/** The npm name to use for a folder this project has no copy of, when it installs that package. */
const installedAs = (path) => {
	const found = PACKAGE_FOLDER.exec(path);
	const name = `@gentlemans-stack/${found?.groups.name}`;
	return found && !existsSync(join(root, found[0])) ? name : undefined;
};

const pageUrl = (page, hash) => `${SITE_URL}/docs/${page}/${hash}`;
/** The project keeps only a few of the stack's pages; the others are on the website. */
const missingPage = (path) => {
	const page = DOCS_PAGE.exec(path)?.groups.page;
	return page && !existsSync(join(root, path)) ? page : undefined;
};

/** The shipped Markdown with this project's names and places. */
const adapted = (file) => {
	const content = readFileSync(join(source, file));
	if (!file.endsWith(".md")) {
		return content;
	}
	return Buffer.from(
		content
			.toString()
			.replace(CLOUD_SKILL_LINE, (line) => (existsSync(join(root, "platforms/gcp/.claude")) ? line : ""))
			.replace(STACK_NAME, (full, name) => (own.has(`${scope}/${name}`) ? `${scope}/${name}` : full))
			.replace(CODE_SPAN, (span, code) => {
				const name = installedAs(code);
				return name ? `\`${name}\`` : span;
			})
			.replace(MARKDOWN_LINK, (link, to) => {
				const [path, hash] = to.split("#");
				const inProject = relative(root, resolve(target, dirname(file), path))
					.split(sep)
					.join("/");
				const name = installedAs(inProject);
				if (name) {
					return `](https://www.npmjs.com/package/${name})`;
				}
				const page = missingPage(inProject);
				return page ? `](${pageUrl(page, hash ? `#${hash}` : "")})` : link;
			})
			.replace(DOCS_MENTION, (mention, page, hash = "") => (missingPage(`docs/${page}.md`) ? pageUrl(page, hash) : mention))
	);
};
const lockFile = join(target, LOCK);
const locked = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, "utf8")).files : {};
const walk = (dir, prefix = "") =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		// Agentry links its shelf skills in as symlinks; they are not the stack's to copy.
		if (entry.isSymbolicLink() || entry.name === "__pycache__") {
			return [];
		}
		const file = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (entry.isDirectory()) {
			return walk(join(dir, entry.name), file);
		}
		return entry.isFile() ? [file] : [];
	});
const hasFlutterApp = globSync("apps/*/pubspec.yaml", { cwd: root }).length > 0;
const shipped = walk(source)
	.filter((file) => hasFlutterApp || !FLUTTER_SKILLS.test(file))
	.sort();

const writes = [];
const removals = [];
const edited = [];
const next = {};
for (const file of shipped) {
	const path = join(target, file);
	const wanted = hashOfText(adapted(file));
	const current = existsSync(path) ? hashOf(path) : undefined;
	next[file] = wanted;
	if (current === wanted) {
		continue;
	}
	if (current === undefined || current === locked[file] || force) {
		writes.push(file);
	} else {
		edited.push(file);
		// What was last copied, so the file still counts as edited next time.
		if (locked[file]) {
			next[file] = locked[file];
		} else {
			delete next[file];
		}
	}
}
for (const [file, hash] of Object.entries(locked)) {
	const path = join(target, file);
	if (shipped.includes(file) || !existsSync(path)) {
		continue;
	}
	if (hashOf(path) === hash || force) {
		removals.push(file);
	} else {
		edited.push(file);
		next[file] = hash;
	}
}

for (const file of writes) {
	console.log(`write  ${file}`);
}
for (const file of removals) {
	console.log(`delete ${file}`);
}
for (const file of edited) {
	console.log(`edited ${file}`);
}
if (check) {
	process.exit(writes.length + removals.length + edited.length > 0 ? 1 : 0);
}
if (edited.length > 0 && !keepEdited) {
	console.error("\nNothing was written: the files marked edited differ from what the stack copied. Pass --force or --keep-edited.");
	process.exit(1);
}
if (dryRun) {
	process.exit(0);
}
for (const file of writes) {
	mkdirSync(dirname(join(target, file)), { recursive: true });
	writeFileSync(join(target, file), adapted(file));
}
for (const file of removals) {
	rmSync(join(target, file));
	try {
		rmdirSync(dirname(join(target, file)));
	} catch {
		// The folder still holds other files.
	}
}
mkdirSync(target, { recursive: true });
writeFileSync(lockFile, `${JSON.stringify({ files: Object.fromEntries(Object.entries(next).sort()) }, null, "\t")}\n`);
console.log(`skills: ${writes.length} written, ${removals.length} deleted, ${edited.length} left as edited`);
