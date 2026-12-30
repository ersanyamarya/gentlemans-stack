import assert from "node:assert/strict";
import { test } from "node:test";
import { groupByPackage, judge, parseChangedLines, readReport } from "./mutation.mjs";

const diff = (file, ...body) => [`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, ...body].join("\n");

test("reads added and changed lines, and skips pure deletions and deleted files", () => {
	const text = [
		diff("libs/auth/src/a.ts", "@@ -1,2 +1,3 @@ const x", "+a", "+b", "+c", "@@ -9 +10 @@", "+d", "@@ -20,2 +20,0 @@", "-e", "-f"),
		"diff --git a/libs/auth/src/gone.ts b/libs/auth/src/gone.ts",
		"--- a/libs/auth/src/gone.ts",
		"+++ /dev/null",
		"@@ -1,2 +0,0 @@",
	].join("\n");
	assert.deepEqual(parseChangedLines(text), [
		{ end: 3, file: "libs/auth/src/a.ts", start: 1 },
		{ end: 10, file: "libs/auth/src/a.ts", start: 10 },
	]);
});

test("an added line that looks like a diff header does not change the file", () => {
	const text = diff("libs/auth/src/a.ts", "@@ -1 +1 @@", "+++ b/libs/other/src/b.ts", "@@ -5 +5 @@", "+x");
	assert.deepEqual(
		parseChangedLines(text).map(({ file }) => file),
		["libs/auth/src/a.ts", "libs/auth/src/a.ts"]
	);
});

test("groups by package and leaves out specs, entry points, config and untested layers", () => {
	const at = (file) => ({ end: 4, file, start: 2 });
	const packages = groupByPackage(
		[
			"libs/auth/src/a.ts",
			"libs/auth/src/b.ts",
			"platforms/gcp/auth-firebase/src/a.ts",
			"libs/auth/src/a.spec.ts",
			"libs/auth/vitest.config.mts",
			"services/todo-service/src/main.ts",
			"services/todo-service/src/migrate.ts",
			"services/todo-service/src/lib/config/index.ts",
			"contracts/todo-contracts/src/a.ts",
			"apps/todo-ui/src/a.ts",
		].map(at)
	);
	assert.deepEqual(Object.fromEntries(packages), {
		"libs/auth": ["src/a.ts:2-4", "src/b.ts:2-4"],
		"platforms/gcp/auth-firebase": ["src/a.ts:2-4"],
	});
});

test("counts killed and timed-out mutants as caught, and lists the ones no test noticed", () => {
	const mutant = (status) => ({ location: { start: { line: 2 } }, mutatorName: "Any", replacement: "a >\n b", status });
	const mutants = ["Killed", "Timeout", "Survived", "NoCoverage", "Ignored", "CompileError"].map(mutant);
	const { caught, missed } = readReport("libs/auth", { files: { "src/a.ts": { mutants, source: "x\n\ta >= b" } } });
	assert.equal(caught, 2);
	assert.deepEqual(missed, [
		{ code: "a >= b", covered: true, line: 2, path: "libs/auth/src/a.ts", replacement: "a > b" },
		{ code: "a >= b", covered: false, line: 2, path: "libs/auth/src/a.ts", replacement: "a > b" },
	]);
});

test("fails only when both the score and the number of misses are bad", () => {
	const verdict = (caught, misses) => judge({ allowedMisses: 2, caught, minScore: 70, missed: Array.from({ length: misses }) }).ok;
	assert.equal(verdict(0, 0), true);
	assert.equal(verdict(0, 2), true);
	assert.equal(verdict(0, 3), false);
	assert.equal(verdict(6, 3), false);
	assert.equal(verdict(7, 3), true);
});
