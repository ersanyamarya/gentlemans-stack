import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "init-project.mjs");
// `--dry-run` so that a case that wrongly passes its checks still writes nothing to this checkout.
const COMING = /The app product is coming\. Use --product web\./u;
const UNKNOWN_PRODUCT = /--product must be web or app, got "desktop"/u;
const BAD_SLUG = /--slug must be kebab-case/u;
const NEEDS_SLUG = /--files-only needs --slug/u;
const PRODUCT_FLAG = /--product <p>/u;
const PREVIEW_SLUG = /preview-me/u;
const HIDDEN_FLAGS = /--identity|--skip-mobile/u;
const run = (...args) => spawnSync("node", [script, "--dry-run", "--yes", ...args], { encoding: "utf8" });

test("the app product stops before anything else is checked", () => {
	const result = run("--product", "app", "--slug", "Not Kebab");

	assert.equal(result.status, 1);
	assert.match(result.stderr, COMING);
});

test("an unknown product is refused with the choices", () => {
	const result = run("--product=desktop");

	assert.equal(result.status, 1);
	assert.match(result.stderr, UNKNOWN_PRODUCT);
});

test("web is the default product", () => {
	const result = run("--slug", "Not Kebab");

	assert.match(result.stderr, BAD_SLUG);
});

test("--help names --product, and neither the sign-in nor the removed Flutter flag", () => {
	const { stdout } = spawnSync("node", [script, "--help"], { encoding: "utf8" });

	assert.match(stdout, PRODUCT_FLAG);
	assert.doesNotMatch(stdout, HIDDEN_FLAGS);
});

test("--files-only refuses to take the slug from the folder name", () => {
	const result = run("--files-only");

	assert.equal(result.status, 1);
	assert.match(result.stderr, NEEDS_SLUG);
});

test("a preview without a terminal takes the default for every answer not given", () => {
	const { status, stderr, stdout } = spawnSync("node", [script, "--dry-run", "--slug", "preview-me"], { encoding: "utf8" });
	assert.equal(status, 0, stderr);
	assert.match(stdout, PREVIEW_SLUG);
});
