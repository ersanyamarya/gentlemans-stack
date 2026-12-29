/**
 * Decide what a later stack version does to each copied file of a project, from three lists of `{ hash, path }`: the copy made
 * from the version the project started on, the copy made from the new version, and the project itself.
 *
 * - `unchanged`: leave the project as it is (the stack did not change the file, or the project already matches).
 * - `update`: the project did not edit it; take the new one.
 * - `merge`: both sides changed it, both added it, or the stack removed a file the project edited.
 * - `add`: new in the stack. `delete`: removed by the stack and not edited here.
 * - `deletedHere`: the project removed it and the stack changed it. It stays removed.
 *
 * Used by: `copied-files.test.mjs`; the command that updates a project's copied files (Phase 4 of the starter plan) will.
 */

// An absent file has the hash `undefined`.
const action = (before, after, here) => {
	if (before === after) {
		return "unchanged";
	}
	if (here === before) {
		if (after === undefined) {
			return "delete";
		}
		return before === undefined ? "add" : "update";
	}
	if (here === after) {
		return "unchanged";
	}
	return here === undefined ? "deletedHere" : "merge";
};

const byPath = (files) => new Map(files.map(({ hash, path }) => [path, hash]));

export const sortCopiedFiles = ({ newFiles, oldFiles, projectFiles }) => {
	const before = byPath(oldFiles);
	const after = byPath(newFiles);
	const here = byPath(projectFiles);
	const sorted = { add: [], delete: [], deletedHere: [], merge: [], unchanged: [], update: [] };
	for (const path of [...new Set([...before.keys(), ...after.keys(), ...here.keys()])].sort()) {
		sorted[action(before.get(path), after.get(path), here.get(path))].push(path);
	}
	return sorted;
};
