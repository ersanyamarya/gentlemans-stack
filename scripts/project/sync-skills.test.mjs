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

test("compares and writes a skill with the project's own names, as init-project left it", () => {
	write("project/package.json", '{ "name": "@acme/source" }\n');
	write("project/pnpm-workspace.yaml", "packages:\n  - ui-libs/*\n");
	write("project/ui-libs/design-system/package.json", '{ "name": "@acme/design-system" }\n');
	write("project/docs/kept.md", "kept\n");
	const shipped = [
		"`@gentlemans-stack/design-system/form` and `@gentlemans-stack/email`",
		"`libs/app-errors`, `libs/app-errors/src/x.ts`, `apps/unknown` and [code](../../../libs/app-errors)",
		"[errors](../../../docs/errors.md#codes), [kept](../../../docs/kept.md) and [web](https://example.com/a.md)",
		"Read `docs/errors.md`; `docs/kept.md` stays.",
		"- Vendor providers are tested in their platform package (`platforms/gcp/auth-firebase`, with the nested",
		"  `platforms/gcp/.claude/skills/firebase-auth-tests` skill).",
		"",
	].join("\n");
	const adapted = [
		"`@acme/design-system/form` and `@gentlemans-stack/email`",
		"`@gentlemans-stack/app-errors`, `@gentlemans-stack/app-errors`, `apps/unknown` and [code](https://www.npmjs.com/package/@gentlemans-stack/app-errors)",
		"[errors](https://gentlemans-stack.sanyamarya.com/docs/errors/#codes), [kept](../../../docs/kept.md) and [web](https://example.com/a.md)",
		"Read `https://gentlemans-stack.sanyamarya.com/docs/errors/`; `docs/kept.md` stays.",
		"",
	].join("\n");
	write("package/.claude/skills/gamma/SKILL.md", shipped);
	write("project/.claude/skills/gamma/SKILL.md", adapted);

	assert.equal(run("--check").status, 0, run("--check").stdout);

	rmSync(join(project, ".claude/skills/gamma"), { recursive: true });
	assert.equal(run().status, 0);
	assert.equal(read("gamma/SKILL.md"), adapted);
});

test("gives the Flutter skills only to a project with a Flutter app", () => {
	write("package/.claude/skills/add-flutter-page/SKILL.md", "page\n");

	assert.equal(run().status, 0);
	assert.equal(existsSync(join(project, ".claude/skills/add-flutter-page")), false);

	write("project/apps/mobile/pubspec.yaml", "name: mobile\n");

	assert.equal(run().status, 0);
	assert.equal(read("add-flutter-page/SKILL.md"), "page\n");
});
