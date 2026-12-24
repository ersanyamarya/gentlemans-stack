import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = resolve(dirname(fileURLToPath(import.meta.url)), "decode-stack.mjs");
const USAGE = "Usage: node scripts/observability/decode-stack.mjs --maps <dir> [stack-file]";

// Generated line 1 holds `render` at column 1 (source line 1) and at column 10 (source line 6, column 4).
const MAP = {
	file: "app.js",
	mappings: "AAAA,SAKG",
	names: [],
	sources: ["src/a.ts"],
	version: 3,
};

let root;
let maps;

before(() => {
	root = mkdtempSync(join(tmpdir(), "decode-stack-"));
	maps = join(root, "maps");
	mkdirSync(maps);
	writeFileSync(join(maps, "app.js.map"), JSON.stringify(MAP));
	// A map beside the maps folder, reachable only by walking up out of it.
	writeFileSync(join(root, "x.js.map"), JSON.stringify(MAP));
});

after(() => {
	rmSync(root, { force: true, recursive: true });
});

const decode = ({ input, file, args = ["--maps", maps] }) => {
	const extra = file ? [file] : [];
	return spawnSync(process.execPath, [script, ...args, ...extra], {
		encoding: "utf8",
		input,
	});
};

test("turns a Chrome frame into the original file, line and column", () => {
	const result = decode({ input: "Error: boom\n    at render (https://a.test/assets/app.js:1:10)\n" });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "Error: boom\n    at render (src/a.ts:6:4)\n");
});

test("turns a Firefox frame into the original file, line and column", () => {
	const result = decode({ input: "render@https://a.test/assets/app.js:1:10\n" });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "render@src/a.ts:6:4\n");
});

test("keeps the offset from the segment before a column that has no segment of its own", () => {
	const result = decode({ input: "at render (https://a.test/assets/app.js:1:5)" });
	assert.equal(result.stdout, "at render (src/a.ts:1:5)");
});

test("leaves a frame unchanged when its map is missing", () => {
	const frame = "at other (https://a.test/assets/other.js:1:10)";
	const result = decode({ input: frame });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, frame);
});

test("does not read a map outside the maps folder through a path that leaves it", () => {
	// `x.js.map` exists beside the maps folder only. The decoder keeps the base name, so it looks inside the folder
	// and finds nothing: the frame stays as it was.
	const frame = "at render (https://a.test/../../x.js:1:10)";
	const result = decode({ input: frame });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, frame);
});

test("reads the stack from a file", () => {
	const stackFile = join(root, "stack.txt");
	writeFileSync(stackFile, "at render (https://a.test/assets/app.js:1:10)");
	const result = decode({ file: stackFile });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "at render (src/a.ts:6:4)");
});

test("reads the stack from standard input when no file is given", () => {
	const result = decode({ input: "at render (https://a.test/assets/app.js:1:1)" });
	assert.equal(result.stdout, "at render (src/a.ts:1:1)");
});

test("fails with the usage line when --maps is missing", () => {
	const result = decode({ args: [], input: "" });
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes(USAGE), result.stderr);
});

test("fails with the usage line when the --maps folder does not exist", () => {
	const result = decode({ args: ["--maps", join(root, "missing")], input: "" });
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes(USAGE), result.stderr);
});
