import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";
import { removeReleaseFlow } from "./lib/publishing.mjs";

const root = mkdtempSync(join(tmpdir(), "publishing-"));
after(() => rmSync(root, { force: true, recursive: true }));

const write = (file, value) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), typeof value === "string" ? value : JSON.stringify(value));
};
const MENTIONS_RELEASE =
	/release\.yml|release-plan|first-publish|wait-for-tarballs|release tag|tag v\*|publishes the npm|verdaccio/iu;
const VERIFY_IS_FIRST_PRE_PUSH_JOB = /piped: true\n {2}jobs:\n(?: {4}#[^\n]*\n)? {4}- name: verify/u;
const read = (file) => JSON.parse(readFileSync(join(root, file), "utf8"));

// The stack's own files, so a reworded hook or doc fails here and not in someone's copy.
test("a copy loses the release workflow, the tag check and every mention of them", () => {
	const stack = resolve(import.meta.dirname, "../..");
	const described = [
		"AGENTS.md",
		"README.md",
		"docs/backlog.md",
		"docs/ci-cd.md",
		"docs/diagrams/change-path.svg",
		"docs/diagrams/git-hooks.svg",
		"docs/git-hooks.md",
		"lefthook.yml",
	];
	for (const file of described) {
		write(file, readFileSync(join(stack, file), "utf8"));
	}
	write(".github/workflows/release.yml", "");
	write(".verdaccio/config.yml", "");
	write("package.json", { name: "@s/source", nx: { targets: { "local-registry": {} } } });
	write("scripts/release/release-plan.mjs", "");

	removeReleaseFlow(root);

	assert.ok(!existsSync(join(root, ".github/workflows/release.yml")));
	assert.ok(!existsSync(join(root, "scripts/release/release-plan.mjs")));
	for (const file of described) {
		const text = readFileSync(join(root, file), "utf8");
		assert.doesNotMatch(text, MENTIONS_RELEASE, file);
	}
	assert.match(readFileSync(join(root, "lefthook.yml"), "utf8"), VERIFY_IS_FIRST_PRE_PUSH_JOB);
	assert.equal(read("package.json").nx, undefined);
});
