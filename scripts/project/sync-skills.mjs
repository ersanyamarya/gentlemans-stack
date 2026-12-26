#!/usr/bin/env node
/**
 * Copy the stack's agent skills into this project's `.claude/skills`, as `stack-scripts skills`. A lock file records what was
 * copied, so an update never overwrites a skill file the project edited, and never touches the project's own skills.
 *
 * Used by: a project after it upgrades the stack's packages.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";

const LOCK = ".stack-skills.json";
// Turns a fresh copy of the stack into a project, so it has nothing to do in one.
const STACK_ONLY = new Set(["setup-project"]);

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

const hashOf = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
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
const shipped = walk(source)
	.filter((file) => !STACK_ONLY.has(file.split("/")[0]))
	.sort();

const writes = [];
const removals = [];
const edited = [];
const next = {};
for (const file of shipped) {
	const path = join(target, file);
	const wanted = hashOf(join(source, file));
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
	writeFileSync(join(target, file), readFileSync(join(source, file)));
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
