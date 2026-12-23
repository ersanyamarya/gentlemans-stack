import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "docs-lint.mjs");

const GOOD_PAGE = "---\ntitle: Guide\ndescription: How to use it.\n---\n\n# Guide\n";
const GOOD_BACKLOG = `---
title: Backlog
description: The roadmap.
---

# Backlog

## Built

### Auth (built)

## Later

### Queues (planned)

### Not planned

- Something.
`;

// Builds a throwaway repo root with one listed page, one listed backlog, and runs docs-lint against it.
const lint = (files, { git = false } = {}) => {
	const root = mkdtempSync(join(tmpdir(), "docs-lint-"));
	try {
		const all = { "docs/backlog.md": GOOD_BACKLOG, "docs/guide.md": GOOD_PAGE, ...files };
		all["apps/docs/site-pages.json"] ??= JSON.stringify(["backlog.md", "guide.md"]);
		for (const [name, content] of Object.entries(all)) {
			mkdirSync(dirname(join(root, name)), { recursive: true });
			writeFileSync(join(root, name), content);
		}
		if (git) {
			spawnSync("git", ["init", "-q", root]);
		}
		const { status, stdout } = spawnSync("node", [script, root], { encoding: "utf8" });
		return { status, stdout };
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
};

test("a fixture with valid pages passes", () => {
	assert.equal(lint({}).status, 0);
});

test("a listed page with no frontmatter fails", () => {
	const { status, stdout } = lint({ "docs/guide.md": "# Guide\n" });
	assert.equal(status, 1);
	assert.ok(stdout.includes("guide.md:1  missing frontmatter"));
});

test("a listed page with no title fails", () => {
	const { status, stdout } = lint({ "docs/guide.md": "---\ndescription: How to use it.\n---\n\n# Guide\n" });
	assert.equal(status, 1);
	assert.ok(stdout.includes("frontmatter needs `title`"));
});

test("a listed page with no description fails", () => {
	const { status, stdout } = lint({ "docs/guide.md": "---\ntitle: Guide\n---\n\n# Guide\n" });
	assert.equal(status, 1);
	assert.ok(stdout.includes("frontmatter needs `description`"));
});

test("a bad status fails and draft or verified pass", () => {
	const withStatus = (value) => `---\ntitle: Guide\ndescription: How to use it.\nstatus: ${value}\n---\n\n# Guide\n`;
	const bad = lint({ "docs/guide.md": withStatus("final") });
	assert.equal(bad.status, 1);
	assert.ok(bad.stdout.includes("`status` must be draft or verified, not `final`"));
	assert.equal(lint({ "docs/guide.md": withStatus("draft") }).status, 0);
	assert.equal(lint({ "docs/guide.md": withStatus("verified") }).status, 0);
});

test("a page that is not in the list is not checked for frontmatter", () => {
	assert.equal(lint({ "docs/extra.md": "# Extra\n" }).status, 0);
});

test("a listed page that does not exist fails", () => {
	const { status, stdout } = lint({ "apps/docs/site-pages.json": JSON.stringify(["backlog.md", "missing.md"]) });
	assert.equal(status, 1);
	assert.ok(stdout.includes("listed page `docs/missing.md` does not exist"));
});

test("a backlog item with no marker fails", () => {
	const { status, stdout } = lint({ "docs/backlog.md": GOOD_BACKLOG.replace("### Queues (planned)", "### Queues") });
	assert.equal(status, 1);
	assert.ok(stdout.includes("backlog.md:14  item heading must end in"));
});

test("a childless group heading is an item and needs a marker", () => {
	const { status, stdout } = lint({ "docs/backlog.md": `${GOOD_BACKLOG}\n## CI\n\n- A workflow.\n` });
	assert.equal(status, 1);
	assert.ok(stdout.includes("item heading must end in"));
});

test("a built marker outside Built, or another marker inside it, fails", () => {
	const outside = lint({ "docs/backlog.md": GOOD_BACKLOG.replace("(planned)", "(built)") });
	assert.ok(outside.stdout.includes("`(built)` is only allowed under `## Built`"));
	const inside = lint({ "docs/backlog.md": GOOD_BACKLOG.replace("(built)", "(planned)") });
	assert.ok(inside.stdout.includes("`(planned)` is not allowed under `## Built`"));
});

const SKILL = "---\nname: demo\ndescription: Use when testing.\n---\n\n# Demo\n";
const TRIGGER = { ".claude/evals/triggers/demo/prompt.md": "Do it.\n" };
const lintSkill = (text, extra = TRIGGER) => lint({ ".claude/skills/demo/SKILL.md": text, ...extra });

test("a skill with valid frontmatter, real paths and a trigger case passes", () => {
	assert.equal(lintSkill(`${SKILL}\nSee \`docs/guide.md\`, \`docs/\` and \`application/json\`.\n`).status, 0);
});

test("a skill that names a missing path fails, also in a reference file", () => {
	const { status, stdout } = lintSkill(SKILL, {
		...TRIGGER,
		".claude/skills/demo/references/a.md": "# A\n\nSee `docs/gone.md`.\n",
	});
	assert.equal(status, 1);
	assert.ok(stdout.includes("references/a.md:3  missing path `docs/gone.md`"));
});

test("a skill without a trigger case fails", () => {
	const { status, stdout } = lintSkill(SKILL, {});
	assert.equal(status, 1);
	assert.ok(stdout.includes("needs a trigger case in .claude/evals/triggers/demo"));
});

test("a skill whose name differs from its folder fails", () => {
	const { status, stdout } = lintSkill(SKILL.replace("name: demo", "name: other"));
	assert.equal(status, 1);
	assert.ok(stdout.includes("frontmatter `name` must be `demo`"));
});

test("a skill description needs quotes when it has a colon", () => {
	const text = "Use when testing: always.";
	assert.ok(lintSkill(SKILL.replace("Use when testing.", text)).stdout.includes("so put it in quotes"));
	assert.equal(lintSkill(SKILL.replace("Use when testing.", `"${text}"`)).status, 0);
});

test("a skill with no description, or one over 1024 characters, fails", () => {
	for (const text of ["", "x".repeat(1025)]) {
		assert.ok(lintSkill(SKILL.replace("Use when testing.", text)).stdout.includes("frontmatter needs a `description`"));
	}
});

test("a skill may name a path that git ignores", () => {
	const files = { ".claude/skills/demo/SKILL.md": `${SKILL}\nDelete \`docs/cache\`.\n`, ".gitignore": "docs/cache/\n", ...TRIGGER };
	assert.equal(lint(files, { git: true }).status, 0);
	assert.equal(lint({ ...files, ".gitignore": "" }, { git: true }).status, 1);
});
