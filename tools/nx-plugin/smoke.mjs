// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Run by `pack-smoke` inside a project that installed the tarball: every generator's factory and schema must load.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("@gentlemans-stack/nx-plugin/package.json"));
const { generators } = require("@gentlemans-stack/nx-plugin/generators.json");

assert.ok(Object.keys(generators).length > 0);
for (const [name, { factory, schema }] of Object.entries(generators)) {
	const [file, exported] = factory.split("#");
	assert.equal(typeof require(join(root, file))[exported], "function", name);
	assert.ok(existsSync(join(root, schema)), name);
}
assert.ok(JSON.parse(readFileSync(join(root, "generators/shared/versions.json"), "utf8")).zod);
