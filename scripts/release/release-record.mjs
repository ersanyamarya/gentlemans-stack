/**
 * The record `release-check.mjs` writes when a commit passes, and the pre-push tag check reads. It is keyed by the tree, not the
 * commit: the release tag is on a merge commit on main whose tree equals the tested branch commit's.
 *
 * Used by: `release-check.mjs` and `release-plan.mjs --from-push`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const RECORD_FILE = ".release-check.json";

export const readRecords = (root) => {
	const file = join(root, RECORD_FILE);
	return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
};

/** The newest record replaces an older one of the same tree. */
export const addRecord = (root, record) => {
	const others = readRecords(root).filter(({ tree }) => tree !== record.tree);
	writeFileSync(join(root, RECORD_FILE), `${JSON.stringify([...others, record], null, "\t")}\n`);
};

export const hasRecord = (root, tree) => readRecords(root).some((record) => record.tree === tree);
