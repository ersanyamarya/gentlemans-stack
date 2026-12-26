import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { stopPublishing } from "./lib/publishing.mjs";

const root = mkdtempSync(join(tmpdir(), "publishing-"));
after(() => rmSync(root, { force: true, recursive: true }));

const write = (file, value) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), typeof value === "string" ? value : JSON.stringify(value));
};
const read = (file) => JSON.parse(readFileSync(join(root, file), "utf8"));

test("a published package loses its tag, publish targets and changelog and becomes private; others are untouched", () => {
	write("pnpm-workspace.yaml", 'packages:\n  - "libs/*"\n');
	write("libs/out/package.json", { name: "@s/out", private: false });
	write("libs/out/project.json", {
		tags: ["type:lib", "publish:npm"],
		targets: { build: {}, "pack-smoke": {}, typecheck: {} },
	});
	write("libs/out/CHANGELOG.md", "# Changelog\n");
	write("libs/out/README.md", "pnpm nx run out:typecheck\npnpm nx run out:build  # dist-npm\npnpm nx run out:pack-smoke\n");
	write("libs/in/package.json", { name: "@s/in", private: false });
	write("libs/in/project.json", { tags: ["type:lib"], targets: { build: {} } });
	write("libs/in/CHANGELOG.md", "# Changelog\n");

	assert.deepEqual(stopPublishing(root), ["libs/out"]);
	assert.deepEqual(read("libs/out/project.json"), { tags: ["type:lib"], targets: { typecheck: {} } });
	assert.equal(read("libs/out/package.json").private, true);
	assert.equal(readFileSync(join(root, "libs/out/README.md"), "utf8"), "pnpm nx run out:typecheck\n");
	assert.ok(!existsSync(join(root, "libs/out/CHANGELOG.md")));
	assert.deepEqual(read("libs/in/project.json"), { tags: ["type:lib"], targets: { build: {} } });
	assert.equal(read("libs/in/package.json").private, false);
	assert.ok(existsSync(join(root, "libs/in/CHANGELOG.md")));
});
