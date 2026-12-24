import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = resolve(dirname(fileURLToPath(import.meta.url)), "keep-source-maps.mjs");

const KEPT_TWO = /Kept 2 source maps/u;

let root;

before(() => {
	root = mkdtempSync(join(tmpdir(), "keep-source-maps-"));
});

after(() => {
	rmSync(root, { force: true, recursive: true });
});

// An app folder with a package.json and a build output. `files` maps a path under the app to its content.
const makeApp = ({ files, version = "1.2.0" }) => {
	const app = mkdtempSync(join(root, "app-"));
	writeFileSync(join(app, "package.json"), JSON.stringify({ name: "app", version }));
	for (const [path, content] of Object.entries(files)) {
		const file = join(app, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, content);
	}
	return app;
};

const run = (app, { release } = {}) => {
	const inherited = Object.entries(process.env).filter(([key]) => key !== "VITE_RELEASE");
	const env = Object.fromEntries(release === undefined ? inherited : [...inherited, ["VITE_RELEASE", release]]);
	return spawnSync(process.execPath, [script, app], { encoding: "utf8", env });
};

const listUnder = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true }).sort() : []);

const standardFiles = {
	".output/public/assets/app.js": "console.log(1)",
	".output/public/assets/app.js.map": "{}",
	".output/public/assets/chunk-1.js.map": "{}",
};

const keptUnder = (app, release) => listUnder(join(app, ".source-maps", release));
const publicFiles = (app) => listUnder(join(app, ".output", "public"));

test("moves the maps out of the public folder into .source-maps/<package version>", () => {
	const app = makeApp({ files: standardFiles });
	const result = run(app);
	assert.equal(result.status, 0, result.stderr);

	assert.deepEqual(keptUnder(app, "1.2.0"), ["app.js.map", "chunk-1.js.map"]);
	assert.deepEqual(publicFiles(app), ["assets", "assets/app.js"]);
	assert.match(result.stdout, KEPT_TWO);
});

test("names the release folder after VITE_RELEASE when it is set", () => {
	const app = makeApp({ files: standardFiles });
	const result = run(app, { release: "abc123" });
	assert.equal(result.status, 0, result.stderr);

	assert.deepEqual(keptUnder(app, "abc123"), ["app.js.map", "chunk-1.js.map"]);
	assert.equal(existsSync(join(app, ".source-maps", "1.2.0")), false);
});

test("fails when the build made no source maps", () => {
	const app = makeApp({ files: { ".output/public/assets/app.js": "console.log(1)" } });
	const result = run(app);
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes("The build made no source maps"), result.stderr);
});

test("fails when a map is left elsewhere under .output", () => {
	const app = makeApp({
		files: { ...standardFiles, ".output/server/entry.js.map": "{}" },
	});
	const result = run(app);
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes("Source maps are still in the build output"), result.stderr);
	assert.ok(result.stderr.includes("entry.js.map"), result.stderr);
});

test("rejects a VITE_RELEASE that is a path, and moves nothing", () => {
	const app = makeApp({ files: standardFiles });
	const result = run(app, { release: "../x" });
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes("VITE_RELEASE must be a plain name"), result.stderr);
	assert.equal(existsSync(join(app, ".source-maps")), false);
	assert.ok(publicFiles(app).includes("assets/app.js.map"));
});

test("fails when two maps have one file name", () => {
	const app = makeApp({
		files: {
			".output/public/assets/app.js.map": "{}",
			".output/public/vendor/app.js.map": "{}",
		},
	});
	const result = run(app);
	assert.notEqual(result.status, 0);
	assert.ok(result.stderr.includes("Two source maps are named app.js.map"), result.stderr);
});
