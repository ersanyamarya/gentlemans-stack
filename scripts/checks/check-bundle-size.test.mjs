import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { findImportCycles, measureBudgets } from "../lib/bundle-size.mjs";

const LARGEST_FILE = /assets\/a\.js/u;
const NO_MATCH = /matches no file/u;

// Random bytes do not compress, so the gzip size is close to the raw size.
const incompressible = (bytes) => randomBytes(bytes);

const withDir = (files, run) => {
	const dir = mkdtempSync(join(tmpdir(), "bundle-size-"));
	try {
		for (const [name, content] of Object.entries(files)) {
			mkdirSync(dirname(join(dir, name)), { recursive: true });
			writeFileSync(join(dir, name), content);
		}
		return run(dir);
	} finally {
		rmSync(dir, { force: true, recursive: true });
	}
};

test("a total budget sums the matching files and flags an overrun", () => {
	const files = { "assets/a.js": incompressible(4000), "assets/b.js": incompressible(4000), "assets/c.css": "a{}" };
	withDir(files, (dir) => {
		const [pass] = measureBudgets({ budgets: [{ glob: "assets/*.js", maxGzipKb: 20, name: "js" }], dir });
		assert.equal(pass.ok, true);
		assert.ok(pass.actualKb > 5 && pass.actualKb < 9);
		const [fail] = measureBudgets({ budgets: [{ glob: "assets/*.js", maxGzipKb: 3, name: "js" }], dir });
		assert.equal(fail.ok, false);
	});
});

test("an each budget measures the largest file", () => {
	const files = { "assets/a.js": incompressible(6000), "assets/b.js": "x" };
	withDir(files, (dir) => {
		const rows = measureBudgets({ budgets: [{ glob: "assets/*.js", maxGzipKb: 3, name: "js", scope: "each" }], dir });
		assert.equal(rows.length, 1);
		assert.equal(rows[0].ok, false);
		assert.match(rows[0].name, LARGEST_FILE);
	});
});

test("a glob that matches nothing is an error, so a renamed folder cannot hide a regression", () => {
	withDir({ "a.txt": "x" }, (dir) => {
		assert.throws(() => measureBudgets({ budgets: [{ glob: "assets/*.js", maxGzipKb: 1, name: "js" }], dir }), NO_MATCH);
	});
});

test("finds chunks that import each other, through static imports only", () => {
	const files = {
		"assets/a.js": 'import{x}from"./b.js";export const a=1;',
		"assets/b.js": 'export*from"./c.js";',
		"assets/c.js": 'import"./a.js";const d=()=>import("./d.js");',
		"assets/d.js": 'const c=()=>import("./c.js");',
	};
	withDir(files, (dir) => {
		assert.deepEqual(findImportCycles(dir), ["assets/a.js -> assets/b.js -> assets/c.js -> assets/a.js"]);
	});
	withDir({ "assets/a.js": 'import{x}from"./b.js";', "assets/b.js": "export const x=1;" }, (dir) => {
		assert.deepEqual(findImportCycles(dir), []);
	});
});
