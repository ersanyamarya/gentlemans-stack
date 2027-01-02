import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { addRecord } from "./release-record.mjs";

const script = join(dirname(fileURLToPath(import.meta.url)), "release-plan.mjs");
const made = [];
const ENTRY = (version) => `# Changelog\n\n## [${version}] - 2026-12-19\n\n- Something.\n`;
const GOOD = {
	packages: [{ changelog: ENTRY("1.2.3"), dir: "tools/alpha", name: "@s/alpha", version: "1.2.3" }],
	rootChangelog: ENTRY("1.2.3"),
	rootVersion: "1.2.3",
	tag: "v1.2.3",
};

const write = (root, file, text) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};

/** A git repo with a root package.json, a root CHANGELOG.md and publishable packages, tagged. */
const makeRepo = ({ packages, rootChangelog, rootVersion, tag }) => {
	const root = mkdtempSync(join(tmpdir(), "release-plan-"));
	made.push(root);
	write(root, "package.json", JSON.stringify({ name: "root", version: rootVersion }));
	if (rootChangelog) {
		write(root, "CHANGELOG.md", rootChangelog);
	}
	for (const { changelog, dir, files = {}, name, version, ...manifest } of packages) {
		write(root, `${dir}/package.json`, JSON.stringify({ name, version, ...manifest }));
		for (const [file, text] of Object.entries(files)) {
			write(root, `${dir}/${file}`, text);
		}
		write(root, `${dir}/project.json`, JSON.stringify({ name: name.split("/")[1], tags: ["publish:npm"] }));
		if (changelog) {
			write(root, `${dir}/CHANGELOG.md`, changelog);
		}
	}
	const git = (...args) =>
		execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, stdio: "ignore" });
	git("init", "-q");
	git("add", "-A");
	git("commit", "-q", "-m", "release");
	if (tag) {
		git("tag", tag);
	}
	return root;
};

const run = (cwd, args, input) => spawnSync("node", [script, ...args], { cwd, encoding: "utf8", input });

/** What a passed `pnpm release:check` of the tag's files leaves behind. */
const checked = (root, ref = "HEAD") => {
	addRecord(root, { tree: execFileSync("git", ["rev-parse", `${ref}^{tree}`], { cwd: root, encoding: "utf8" }).trim() });
	return root;
};

after(() => {
	for (const root of made) {
		rmSync(root, { force: true, recursive: true });
	}
});

test("--help prints the usage and exits 0", () => {
	const result = run(process.cwd(), ["--help"]);
	assert.equal(result.status, 0);
	assert.ok(result.stdout.includes("Usage: node scripts/release/release-plan.mjs"), result.stdout);
});

test("a ready release lists the package it publishes", () => {
	const result = run(makeRepo(GOOD), ["v1.2.3"]);
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("publish  @s/alpha  tools/alpha"), result.stdout);
});

test("--json prints the plan with the Nx project name", () => {
	const result = run(makeRepo(GOOD), ["v1.2.3", "--json"]);
	const plan = JSON.parse(result.stdout);
	assert.equal(plan.version, "1.2.3");
	assert.deepEqual(plan.selected, [{ dir: "tools/alpha", name: "@s/alpha", project: "alpha" }]);
	assert.deepEqual(plan.problems, []);
});

test("every publishable package is published, with an older changelog entry or no changelog at all", () => {
	const beta = { changelog: ENTRY("1.2.2"), dir: "tools/beta", name: "@s/beta", version: "1.2.3" };
	const gamma = { dir: "libs/gamma", name: "@s/gamma", version: "1.2.3" };
	const result = run(makeRepo({ ...GOOD, packages: [...GOOD.packages, beta, gamma] }), ["v1.2.3"]);
	assert.equal(result.status, 0, result.stderr);
	for (const line of ["publish  @s/alpha  tools/alpha", "publish  @s/beta  tools/beta", "publish  @s/gamma  libs/gamma"]) {
		assert.ok(result.stdout.includes(line), result.stdout);
	}
	assert.ok(!result.stdout.includes("skip"), result.stdout);
});

test("a package version that differs from the tag fails and says to run pnpm bump", () => {
	const stale = { ...GOOD.packages[0], version: "1.2.2" };
	const result = run(makeRepo({ ...GOOD, packages: [stale] }), ["v1.2.3"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("@s/alpha (tools/alpha/package.json) is at 1.2.2, the tag is 1.2.3"), result.stderr);
});

test("a root package.json that differs from the tag fails", () => {
	const result = run(makeRepo({ ...GOOD, rootVersion: "1.0.0" }), ["v1.2.3"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("package.json is at 1.0.0, the tag is 1.2.3"), result.stderr);
});

test("a missing root changelog entry fails", () => {
	const result = run(makeRepo({ ...GOOD, rootChangelog: ENTRY("1.2.2") }), ["v1.2.3"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("CHANGELOG.md has no entry for 1.2.3"), result.stderr);
});

test("no publishable package at all fails", () => {
	const result = run(makeRepo({ ...GOOD, packages: [] }), ["v1.2.3"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("nothing to publish"), result.stderr);
});

test("a tag that is not v<major>.<minor>.<patch> fails", () => {
	const result = run(makeRepo({ ...GOOD, tag: "vnext" }), ["vnext"]);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes('"vnext" is not a release tag'), result.stderr);
});

test("--ref reads another ref, so a release can be checked before it is tagged", () => {
	const result = run(makeRepo({ ...GOOD, tag: undefined }), ["v1.2.3", "--ref", "HEAD"]);
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("files read from HEAD"), result.stdout);
});

test("--from-push checks each pushed v* tag and ignores branches, other tags and deletions", () => {
	const root = checked(makeRepo(GOOD));
	const sha = "a".repeat(40);
	const stdin = [
		`refs/heads/main ${sha} refs/heads/main ${sha}`,
		`refs/tags/some-tool-v0.1.0 ${sha} refs/tags/some-tool-v0.1.0 ${"0".repeat(40)}`,
		`refs/tags/v1.2.3 ${sha} refs/tags/v1.2.3 ${"0".repeat(40)}`,
		`(delete) ${"0".repeat(40)} refs/tags/v9.9.9 ${sha}`,
		"",
	].join("\n");
	const result = run(root, ["--from-push"], stdin);
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("Release v1.2.3"), result.stdout);
	assert.ok(!result.stdout.includes("some-tool"));
	assert.ok(!result.stdout.includes("v9.9.9"));
});

test("--from-push with no tag pushed prints nothing and passes", () => {
	const result = run(makeRepo(GOOD), ["--from-push"], `refs/heads/main ${"a".repeat(40)} refs/heads/main ${"a".repeat(40)}\n`);
	assert.equal(result.status, 0);
	assert.equal(result.stdout, "");
});

test("--from-push fails the push when a pushed tag is not ready", () => {
	const root = checked(makeRepo({ ...GOOD, rootVersion: "1.0.0" }));
	const sha = "a".repeat(40);
	const result = run(root, ["--from-push"], `refs/tags/v1.2.3 ${sha} refs/tags/v1.2.3 ${"0".repeat(40)}\n`);
	assert.equal(result.status, 1);
});

const pushed = `refs/tags/v1.2.3 ${"a".repeat(40)} refs/tags/v1.2.3 ${"0".repeat(40)}\n`;

test("--from-push refuses a tag that release:check has not passed", () => {
	const result = run(makeRepo(GOOD), ["--from-push"], pushed);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("pnpm release:check has not passed"), result.stderr);
});

test("--from-push accepts a tag on another commit with the tree that passed, and refuses a changed tree", () => {
	const root = checked(makeRepo(GOOD));
	const git = (...args) =>
		execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, stdio: "ignore" });
	git("commit", "-q", "--allow-empty", "-m", "merge");
	git("tag", "-f", "v1.2.3");
	assert.equal(run(root, ["--from-push"], pushed).status, 0);
	write(root, "extra.txt", "x");
	git("add", "extra.txt");
	git("commit", "-q", "-m", "later");
	git("tag", "-f", "v1.2.3");
	assert.equal(run(root, ["--from-push"], pushed).status, 1);
});

test("the usage error is clear with no tag", () => {
	const result = run(makeRepo(GOOD), []);
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes("Usage: node scripts/release/release-plan.mjs"), result.stderr);
});

const NOTES = "# Changelog\n\n## [Unreleased]\n\n## [1.2.3] - 2026-12-19\n\n### Added\n\n- Something.\n\n## [1.2.2]\n\n- Older.\n";

test("--notes prints the root entry of the tag and nothing of its neighbours", () => {
	const result = run(makeRepo({ ...GOOD, rootChangelog: NOTES }), ["v1.2.3", "--notes"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "### Added\n\n- Something.\n");
});

test("--notes fails when the entry is missing or empty", () => {
	const missing = run(makeRepo({ ...GOOD, rootChangelog: ENTRY("1.2.2") }), ["v1.2.3", "--notes"]);
	assert.equal(missing.status, 1);
	assert.ok(missing.stderr.includes("has no entry for 1.2.3"), missing.stderr);
	const empty = run(makeRepo({ ...GOOD, rootChangelog: "## [1.2.3]\n\n## [1.2.2]\n- x\n" }), ["v1.2.3", "--notes"]);
	assert.equal(empty.status, 1);
	assert.ok(empty.stderr.includes("is empty"), empty.stderr);
});

test("--notes cannot be combined with --json", () => {
	const result = run(makeRepo(GOOD), ["v1.2.3", "--notes", "--json"]);
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes("Usage: node scripts/release/release-plan.mjs"), result.stderr);
});

/** `npm view` answering from a fixed list, so --registry runs without the network. */
const fakeNpm = (published) => {
	const bin = mkdtempSync(join(tmpdir(), "release-plan-npm-"));
	made.push(bin);
	writeFileSync(
		join(bin, "npm"),
		`#!/bin/sh\ncase "$2" in ${published.map((spec) => `${spec}) echo "\${2##*@}";;`).join(" ")} *) echo E404 >&2; exit 1;; esac\n`,
		{ mode: 0o755 }
	);
	return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
};

test("--registry skips a package whose version is already on npm, and only that version", () => {
	const beta = { dir: "libs/beta", name: "@s/beta", version: "1.2.3" };
	const root = makeRepo({ ...GOOD, packages: [...GOOD.packages, beta] });
	const planWith = (published) => {
		const env = fakeNpm(published);
		const result = spawnSync("node", [script, "v1.2.3", "--registry", "--json"], { cwd: root, encoding: "utf8", env });
		assert.equal(result.status, 0, result.stderr);
		const { selected, skipped } = JSON.parse(result.stdout);
		return { selected: selected.map(({ name }) => name), skipped };
	};
	assert.deepEqual(planWith(["@s/beta@1.2.3"]), {
		selected: ["@s/alpha"],
		skipped: [{ name: "@s/beta", reason: "1.2.3 is already on npm" }],
	});
	assert.deepEqual(planWith(["@s/beta@1.2.2"]), { selected: ["@s/beta", "@s/alpha"], skipped: [] });
});
