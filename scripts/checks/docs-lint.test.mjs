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
const lint = (files) => {
	const root = mkdtempSync(join(tmpdir(), "docs-lint-"));
	try {
		const all = { "docs/backlog.md": GOOD_BACKLOG, "docs/guide.md": GOOD_PAGE, ...files };
		all["apps/docs/site-pages.json"] ??= JSON.stringify(["backlog.md", "guide.md"]);
		for (const [name, content] of Object.entries(all)) {
			mkdirSync(dirname(join(root, name)), { recursive: true });
			writeFileSync(join(root, name), content);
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
