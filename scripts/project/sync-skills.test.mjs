import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";

const root = mkdtempSync(join(tmpdir(), "sync-skills-"));
const project = join(root, "project");
const write = (file, text) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};
const read = (file) => readFileSync(join(project, ".claude/skills", file), "utf8");

// The script reads the skills beside its own package, so it runs from a copy laid out like the published one.
for (const file of ["project/sync-skills.mjs", "lib/help.mjs", "lib/project.mjs", "lib/workspace.mjs"]) {
	cpSync(resolve(import.meta.dirname, "..", file), join(root, "package/scripts", file));
}
write("package/.claude/skills/alpha/SKILL.md", "alpha 1\n");
write("package/.claude/skills/beta/SKILL.md", "beta 1\n");
write("package/.claude/skills/setup-project/SKILL.md", "stack only\n");
write("shelf/linked/SKILL.md", "agentry shelf\n");
symlinkSync(join(root, "shelf/linked"), join(root, "package/.claude/skills/linked"));
write("project/pnpm-workspace.yaml", "packages: []\n");
write("project/.claude/skills/mine/SKILL.md", "mine\n");

const run = (...args) =>
	spawnSync("node", [join(root, "package/scripts/project/sync-skills.mjs"), ...args], { cwd: project, encoding: "utf8" });

after(() => rmSync(root, { force: true, recursive: true }));

test("copies the stack's skills, leaves the project's own and updates an untouched one", () => {
	assert.equal(run().status, 0);
	assert.equal(read("alpha/SKILL.md"), "alpha 1\n");
	assert.equal(read("mine/SKILL.md"), "mine\n");
	assert.equal(existsSync(join(project, ".claude/skills/setup-project")), false);
	assert.equal(existsSync(join(project, ".claude/skills/linked")), false);
	assert.equal(run("--check").status, 0);

	write("package/.claude/skills/alpha/SKILL.md", "alpha 2\n");

	assert.equal(run("--check").status, 1);
	assert.equal(run().status, 0);
	assert.equal(read("alpha/SKILL.md"), "alpha 2\n");
});

test("writes nothing over an edited file unless told what to do with it", () => {
	write("project/.claude/skills/alpha/SKILL.md", "my alpha\n");
	write("package/.claude/skills/beta/SKILL.md", "beta 2\n");

	assert.equal(run().status, 1);
	assert.equal(read("beta/SKILL.md"), "beta 1\n");

	assert.equal(run("--keep-edited").status, 0);
	assert.equal(read("alpha/SKILL.md"), "my alpha\n");
	assert.equal(read("beta/SKILL.md"), "beta 2\n");
	assert.equal(run().status, 1);

	assert.equal(run("--force").status, 0);
	assert.equal(read("alpha/SKILL.md"), "alpha 2\n");
});

test("deletes a skill the stack dropped, unless it was edited", () => {
	rmSync(join(root, "package/.claude/skills/beta"), { recursive: true });

	assert.equal(run("--dry-run").status, 0);
	assert.equal(read("beta/SKILL.md"), "beta 2\n");
	assert.equal(run().status, 0);
	assert.equal(existsSync(join(project, ".claude/skills/beta")), false);
});
