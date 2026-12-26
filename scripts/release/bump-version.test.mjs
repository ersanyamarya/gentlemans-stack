import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "bump-version.mjs");
const root = mkdtempSync(join(tmpdir(), "bump-version-"));

const write = (file, text) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};
const manifest = (name) => JSON.stringify({ name, version: "1.2.0" });
const versionOf = (dir) => JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")).version;

write("pnpm-workspace.yaml", 'packages:\n  - "libs/*"\n  - "platforms/*/*"\n  - "!libs/left-out"\n');
write("package.json", manifest("root"));
write("apps/phone/pubspec.yaml", "name: phone\nversion: 1.2.0+4\n");
write("libs/alpha/package.json", manifest("@s/alpha"));
write("libs/alpha/dist-npm/package.json", manifest("@s/alpha-built"));
write("libs/left-out/package.json", manifest("@s/left-out"));
write("platforms/gcp/beta/package.json", manifest("@s/beta"));

const run = (...args) => spawnSync("node", [script, ...args], { cwd: root, encoding: "utf8" });

after(() => rmSync(root, { force: true, recursive: true }));

test("a dry run lists packages two levels down, leaves excluded ones out and writes nothing", () => {
	const result = run("minor", "--dry-run");
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("platforms/gcp/beta/package.json"), result.stdout);
	assert.ok(result.stdout.includes("libs/alpha/package.json"), result.stdout);
	assert.ok(!result.stdout.includes("left-out"), result.stdout);
	assert.ok(!result.stdout.includes("dist-npm"), result.stdout);
	assert.equal(versionOf("platforms/gcp/beta"), "1.2.0");
});

test("--yes writes the new version everywhere the dry run listed", () => {
	const result = run("minor", "--yes");
	assert.equal(result.status, 0, result.stderr);
	assert.equal(versionOf("."), "1.3.0");
	assert.equal(versionOf("libs/alpha"), "1.3.0");
	assert.equal(versionOf("platforms/gcp/beta"), "1.3.0");
	assert.equal(versionOf("libs/left-out"), "1.2.0");
	assert.ok(readFileSync(join(root, "apps/phone/pubspec.yaml"), "utf8").includes("version: 1.3.0+5"));
});
