import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport, parseDiff } from "./review-focus.mjs";

const LOOSENED = /loosened/u;
const CHANGED = /coverage minimum changed: `libs\/a\/vitest\.config\.mts`/u;
const REMOVED = /coverage minimum removed/u;
const TEST_DELETED = /test file deleted/u;
const SOURCE_ONLY = /1 source file\(s\) changed and no test file did/u;
const TESTS_SECTION = /### Tests/u;
const QUIET = /Nothing on the watch list\./u;

const diffOf = (file, hunk, lines) =>
	[`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, hunk, ...lines].join("\n");
const report = ({ deleted = [], diff = "", files = [] }) => buildReport({ ...parseDiff(diff), deleted, files });

test("added and removed lines keep their file and line number", () => {
	const { added, removed } = parseDiff(diffOf("a.ts", "@@ -3 +3,2 @@", ["-old", "+new", "+++count"]));
	assert.deepEqual(added, [
		{ file: "a.ts", line: 3, text: "new" },
		{ file: "a.ts", line: 4, text: "++count" },
	]);
	assert.deepEqual(removed, [{ file: "a.ts", text: "old" }]);
});

test("every way of silencing a check is listed with its line", () => {
	const lines = [
		"+// biome-ignore lint: reason",
		"+\t// @ts-expect-error",
		"+// Stryker disable next-line all: reason",
		"+// fallow-ignore-next-line",
		"+// ignore: avoid_print",
		'+\tit.skip("later", () => {});',
	];
	const out = report({ diff: diffOf("libs/a/src/a.ts", "@@ -0,0 +1,6 @@", lines) });
	for (const [index, label] of [
		"lint rule",
		"type error",
		"mutation check",
		"layer or dead-code",
		"Dart lint",
		"test skipped",
	].entries()) {
		assert.match(out, new RegExp(`${label}[^\\n]*a\\.ts:${index + 1}\``, "u"));
	}
});

test("a mention of a silencer in prose or in a string is not listed", () => {
	const lines = ['+const pattern = "biome-ignore"; // see it.skip(', "+Use `// biome-ignore` with a reason."];
	const out = report({ diff: diffOf("docs/a.ts", "@@ -0,0 +1,2 @@", lines) });
	assert.doesNotMatch(out, LOOSENED);
	assert.doesNotMatch(report({ diff: diffOf("a.md", "@@ -0,0 +1 @@", ["+// biome-ignore x: y"]) }), LOOSENED);
});

test("a changed or removed coverage minimum and a deleted test are listed", () => {
	const file = "libs/a/vitest.config.mts";
	const changed = diffOf(file, "@@ -9 +9 @@", ["-thresholds: { lines: 80 },", "+thresholds: { lines: 10 },"]);
	assert.match(report({ diff: changed }), CHANGED);
	assert.match(report({ diff: diffOf(file, "@@ -9 +8,0 @@", ["-thresholds: { lines: 80 },"]) }), REMOVED);
	assert.match(report({ deleted: ["libs/a/src/a.spec.ts"], files: ["libs/a/src/a.spec.ts"] }), TEST_DELETED);
});

test("changed paths are sorted into the areas a reviewer cares about", () => {
	const out = report({
		files: [
			".github/workflows/ci.yml",
			"libs/auth/src/a.ts",
			"contracts/todo-contracts/src/a.ts",
			".claude/skills/x/SKILL.md",
			"libs/auth/package.json",
		],
	});
	for (const title of ["Checks and pipelines", "Sign-in", "Public API", "AI instructions", "Dependencies"]) {
		assert.ok(out.includes(`### ${title}`), title);
	}
});

test("source changes with no test change are pointed out, and a quiet change says so", () => {
	assert.match(report({ files: ["apps/todo-ui/src/a.tsx"] }), SOURCE_ONLY);
	assert.doesNotMatch(report({ files: ["apps/todo-ui/src/a.tsx", "apps/todo-ui/src/a.spec.tsx"] }), TESTS_SECTION);
	assert.match(report({ files: ["docs/a.md"] }), QUIET);
});
