import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "first-publish.mjs");
const made = [];
const RC = "1.3.0-rc.0";
const OURS = {
	file: "release.yml",
	id: "1",
	permissions: ["createPackage"],
	repository: "ersanyamarya/gentlemans-stack",
	type: "github",
};

/**
 * A stand-in for npm: it logs every call, keeps the registry in state.json, and fails where the state says so. Nothing
 * here can reach the real registry, because the test's PATH finds this one first.
 */
const FAKE_NPM = `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const file = process.env.FAKE_NPM_STATE;
const state = JSON.parse(fs.readFileSync(file, "utf8"));
const save = () => fs.writeFileSync(file, JSON.stringify(state));
const fail = (code) => { process.stderr.write("npm error code " + code + "\\n"); process.exit(1); };
state.calls.push(args.join(" "));
save();
const [command, second] = args;
if (command === "--version") console.log(state.npm);
else if (command === "whoami") console.log("someone");
else if (command === "view") {
	const versions = state.versions[second];
	if (!versions) fail("E404");
	console.log(JSON.stringify(versions.length === 1 ? versions[0] : versions));
} else if (command === "publish") {
	const { name, version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
	if (state.failPublish === name) fail("E403");
	state.versions[name] = [...(state.versions[name] ?? []), version];
	save();
} else if (command === "trust" && second === "list") {
	if (state.publishers[args[2]]) console.log(JSON.stringify(state.publishers[args[2]], null, 2));
} else if (command === "trust" && second === "github") {
	state.publishers[args[2]] = ${JSON.stringify(OURS)};
	save();
}
`;

const write = (root, file, text) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};

const addPackage = (root, dir, manifest) => {
	write(root, `${dir}/package.json`, JSON.stringify({ description: "d", version: "1.2.0", ...manifest }));
	write(root, `${dir}/project.json`, JSON.stringify({ tags: ["publish:npm"] }));
};

/** A workspace whose `@s/a-app` depends on `@s/z-base`, plus `@s/old`, which npm already has. */
const makeWorkspace = ({ npm = "11.19.0", publishers = {}, versions = {}, failPublish } = {}) => {
	const root = mkdtempSync(join(tmpdir(), "first-publish-"));
	made.push(root);
	write(root, "pnpm-workspace.yaml", 'packages:\n  - "libs/*"\n');
	write(root, "package.json", JSON.stringify({ name: "root" }));
	write(root, "LICENSE", "MIT");
	const copied = { bin: "./run.mjs", npmCopy: [{ files: ["run.mjs"], from: "." }] };
	for (const [name, extra] of [
		["a-app", { dependencies: { "@s/z-base": "workspace:*" } }],
		["old", {}],
		["z-base", {}],
	]) {
		addPackage(root, `libs/${name}`, { name: `@s/${name}`, ...copied, ...extra });
		for (const file of ["README.md", "CHANGELOG.md", "run.mjs"]) {
			write(root, `libs/${name}/${file}`, "\n");
		}
	}
	mkdirSync(join(root, "bin"));
	writeFileSync(join(root, "bin/npm"), FAKE_NPM, { mode: 0o755 });
	const state = { calls: [], failPublish, npm, publishers, versions: { "@s/old": ["1.2.0"], ...versions } };
	write(root, "state.json", JSON.stringify(state));
	return root;
};

const run = (root, ...args) =>
	spawnSync(process.execPath, [script, ...args], {
		cwd: root,
		encoding: "utf8",
		env: { ...process.env, FAKE_NPM_STATE: join(root, "state.json"), PATH: `${join(root, "bin")}:${process.env.PATH}` },
	});

const stateOf = (root) => JSON.parse(readFileSync(join(root, "state.json"), "utf8"));
const callsOf = (root, start) => stateOf(root).calls.filter((call) => call.startsWith(start));

after(() => {
	for (const root of made) {
		rmSync(root, { force: true, recursive: true });
	}
});

test("without a flag it prints the new packages, dependencies first, and changes nothing", () => {
	const root = makeWorkspace();
	const result = run(root);
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("2 packages are new on npm"), result.stdout);
	assert.ok(result.stdout.indexOf("@s/z-base") < result.stdout.indexOf("@s/a-app"), result.stdout);
	assert.ok(!result.stdout.includes("@s/old"), result.stdout);
	assert.deepEqual([...callsOf(root, "publish"), ...callsOf(root, "trust")], []);
	assert.ok(!existsSync(join(root, "libs/z-base/dist-npm")));
});

test("--publish builds that version and publishes in order with public access and the next tag", () => {
	const root = makeWorkspace();
	const result = run(root, "--version", RC, "--publish");
	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(callsOf(root, "publish"), ["publish --access public --tag next", "publish --access public --tag next"]);
	assert.deepEqual(stateOf(root).versions["@s/a-app"], [RC]);
	const built = JSON.parse(readFileSync(join(root, "libs/a-app/dist-npm/package.json"), "utf8"));
	assert.equal(built.version, RC);
	assert.equal(built.dependencies["@s/z-base"], `^${RC}`);
});

test("--publish stops at the first failure, and the next run publishes only what is missing", () => {
	const root = makeWorkspace({ failPublish: "@s/z-base" });
	const first = run(root, "--version", RC, "--publish");
	assert.equal(first.status, 1);
	assert.ok(first.stderr.includes("Publishing @s/z-base@1.3.0-rc.0 failed"), first.stderr);
	assert.equal(callsOf(root, "publish").length, 1);

	const resumed = makeWorkspace({ versions: { "@s/z-base": [RC] } });
	const second = run(resumed, "--version", RC, "--publish");
	assert.equal(second.status, 0, second.stderr);
	assert.equal(callsOf(resumed, "publish").length, 1);
	assert.deepEqual(stateOf(resumed).versions["@s/a-app"], [RC]);
});

test("it refuses to publish without a release candidate version", () => {
	const root = makeWorkspace();
	assert.equal(run(root, "--publish").status, 1);
	assert.equal(run(root, "--version", "1.3.0", "--publish").status, 1);
	assert.deepEqual(stateOf(root).calls, []);
});

test("--trust adds the publisher where it is missing and skips where it is there", () => {
	const root = makeWorkspace({ publishers: { "@s/z-base": OURS }, versions: { "@s/a-app": [RC], "@s/z-base": [RC] } });
	const result = run(root, "--trust");
	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(callsOf(root, "trust github"), [
		"trust github @s/a-app --repo ersanyamarya/gentlemans-stack --file release.yml --allow-publish --yes",
	]);
	assert.ok(result.stdout.includes("@s/z-base already has this publisher"), result.stdout);
	assert.ok(result.stdout.includes("Push the release tag within 2 days"), result.stdout);
});

test("--trust stops on another publisher, an old npm or a package that is not on npm", () => {
	const published = { "@s/a-app": [RC], "@s/z-base": [RC] };
	const cases = [
		[{ publishers: { "@s/z-base": { ...OURS, file: "other.yml" } }, versions: published }, "another trusted publisher"],
		[{ npm: "11.14.0", versions: published }, "needs npm 11.15"],
		[{ versions: { "@s/z-base": [RC] } }, "Publish these first"],
	];
	for (const [state, message] of cases) {
		const root = makeWorkspace(state);
		const result = run(root, "--trust");
		assert.equal(result.status, 1, message);
		assert.ok(result.stderr.includes(message), result.stderr);
		assert.deepEqual(callsOf(root, "trust github"), [], message);
	}
});
