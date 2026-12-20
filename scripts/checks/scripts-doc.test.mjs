import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "scripts-doc.mjs");

const HEADER = `/**
 * Say hello.
 *
 * Prints a greeting. Run it when you feel polite.
 *
 * Used by: \`pnpm hello\`.
 */
const HELP = { usage: "node scripts/checks/hello.mjs [name]" };
`;

let root;
const put = (path, text) => {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), text);
};
const run = (...flags) => spawnSync("node", [script, ...flags, root], { encoding: "utf8" });

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "scripts-doc-"));
	mkdirSync(join(root, "docs"));
	put("scripts/checks/hello.mjs", HEADER);
});
afterEach(() => rmSync(root, { force: true, recursive: true }));

describe("scripts-doc", () => {
	it("writes a page with the summary, details, usage and who runs the script", () => {
		assert.equal(run("--write").status, 0);
		const page = readFileSync(join(root, "docs/scripts.md"), "utf8");
		assert.ok(page.startsWith("---\ntitle: Scripts\n"));
		assert.ok(page.includes("### `scripts/checks/hello.mjs`\n\nSay hello.\n\nPrints a greeting."));
		assert.ok(page.includes("```bash\nnode scripts/checks/hello.mjs [name]\n```"));
		assert.ok(page.includes("**Used by:** `pnpm hello`."));
	});

	it("passes when the page is current and fails when a header comment changed", () => {
		run("--write");
		assert.equal(run().status, 0);
		put("scripts/checks/hello.mjs", HEADER.replace("Say hello.", "Say goodbye."));
		const result = run();
		assert.equal(result.status, 1);
		assert.ok(result.stderr.includes("out of date. Run `pnpm docs:scripts`."));
	});

	it("reads a header that follows a shebang", () => {
		put("scripts/checks/hello.mjs", `#!/usr/bin/env node\n${HEADER}`);
		assert.equal(run("--write").status, 0);
		assert.ok(readFileSync(join(root, "docs/scripts.md"), "utf8").includes("Say hello."));
	});

	it("fails on a runnable script without a header and writes nothing", () => {
		put("scripts/checks/bare.mjs", "console.log(1);\n");
		const result = run("--write");
		assert.equal(result.status, 1);
		assert.ok(result.stderr.includes("scripts/checks/bare.mjs: no header comment"));
		assert.throws(() => readFileSync(join(root, "docs/scripts.md"), "utf8"));
	});

	it("skips tests and lib files, and rejects a script outside a known folder", () => {
		put("scripts/checks/hello.test.mjs", "// test\n");
		put("scripts/lib/helper.mjs", "export const x = 1;\n");
		assert.equal(run("--write").status, 0);
		const page = readFileSync(join(root, "docs/scripts.md"), "utf8");
		assert.ok(!(page.includes("hello.test") || page.includes("helper")));
		put("scripts/stray.mjs", HEADER);
		const result = run();
		assert.equal(result.status, 1);
		assert.ok(result.stderr.includes("scripts/stray.mjs: put scripts in a folder listed in GROUPS"));
	});
});
