import assert from "node:assert/strict";
import { test } from "node:test";
import { sortCopiedFiles } from "./copied-files.mjs";

// [old, new, project, expected]. `-` is absent; the same letter is the same content. Every pattern of the three.
const CASES = [
	["a", "a", "a", "unchanged"],
	["a", "a", "b", "unchanged"],
	["a", "a", "-", "unchanged"],
	["a", "b", "a", "update"],
	["a", "b", "b", "unchanged"],
	["a", "b", "c", "merge"],
	["a", "b", "-", "deletedHere"],
	["a", "-", "a", "delete"],
	["a", "-", "b", "merge"],
	["a", "-", "-", "unchanged"],
	["-", "a", "-", "add"],
	["-", "a", "a", "unchanged"],
	["-", "a", "b", "merge"],
	["-", "-", "a", "unchanged"],
];

const list = (hash) => (hash === "-" ? [] : [{ hash, path: "file" }]);

for (const [before, after, here, expected] of CASES) {
	test(`old ${before}, new ${after}, project ${here}: ${expected}`, () => {
		const sorted = sortCopiedFiles({ newFiles: list(after), oldFiles: list(before), projectFiles: list(here) });

		assert.deepEqual(
			Object.entries(sorted).filter(([, paths]) => paths.length > 0),
			[[expected, ["file"]]]
		);
	});
}

test("paths are sorted, whatever the order of the lists", () => {
	const files = [
		{ hash: "a", path: "b" },
		{ hash: "a", path: "a" },
	];

	assert.deepEqual(sortCopiedFiles({ newFiles: files, oldFiles: [], projectFiles: [] }).add, ["a", "b"]);
});

// A later release may stop copying a file, as with the stack's CHANGELOG.md: it must not come back.
test("a file the new copy no longer has is not added to a project without it", () => {
	const oldFiles = list("a").map((file) => ({ ...file, path: "CHANGELOG.md" }));

	const sorted = sortCopiedFiles({ newFiles: [], oldFiles, projectFiles: [] });

	assert.deepEqual(sorted.add, []);
	assert.deepEqual(sorted.unchanged, ["CHANGELOG.md"]);
});
