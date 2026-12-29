import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { installFromNpm, missingFromRegistry, publishedPackages, relinkDocs } from "./lib/packages.mjs";

const E500 = /E500/u;
const made = [];
after(() => {
	for (const dir of made) {
		rmSync(dir, { force: true, recursive: true });
	}
});
const folder = () => {
	const dir = mkdtempSync(join(tmpdir(), "packages-"));
	made.push(dir);
	return dir;
};

/** A workspace with one published library, one published tool, and a service and a layer zone that use them. */
const makeWorkspace = () => {
	const root = folder();
	const write = (file, value) => {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		writeFileSync(join(root, file), typeof value === "string" ? value : JSON.stringify(value));
	};
	write("pnpm-workspace.yaml", 'packages:\n  - "libs/*"\n  - "services/*"\n  - "tools/*"\n\ncatalog:\n  zod: ^4.0.0\n');
	write("package.json", { devDependencies: { zod: "catalog:" }, name: "root" });
	write("tsconfig.json", { references: [{ path: "./libs/auth" }, { path: "./services/api" }] });
	write(".fallowrc.json", {
		boundaries: {
			rules: [
				{ allow: [], from: "libs" },
				{ allow: ["libs", "services"], from: "services" },
			],
			zones: [
				{ name: "libs", patterns: ["libs/*/src/**"] },
				{ name: "services", patterns: ["services/*/src/**"] },
			],
		},
	});
	for (const [dir, name] of [
		["libs/auth", "@s/auth"],
		["tools/nx-plugin", "@s/nx-plugin"],
	]) {
		write(`${dir}/package.json`, { name });
		write(`${dir}/project.json`, { tags: ["publish:npm"] });
	}
	write("services/api/package.json", { dependencies: { "@s/auth": "workspace:*", zod: "catalog:" }, name: "@s/api" });
	write("services/api/project.json", { tags: ["type:service"] });
	write("services/api/src/main.ts", "");
	write("libs/README.md", "Overview.\n");
	write(
		"services/api/README.md",
		"[auth](../../libs/auth/README.md#use), `libs/auth/src/index.ts`, [main](src/main.ts) and `zod`.\n"
	);
	return root;
};
const read = (root, file) => readFileSync(join(root, file), "utf8");
const readJson = (root, file) => JSON.parse(read(root, file));

test("the published packages are the ones tagged for npm", () => {
	assert.deepEqual(publishedPackages(makeWorkspace()), [
		{ dir: "libs/auth", name: "@s/auth" },
		{ dir: "tools/nx-plugin", name: "@s/nx-plugin" },
	]);
});

test("published packages are deleted and installed from the catalog at the version", () => {
	const root = makeWorkspace();

	const result = installFromNpm({ packages: publishedPackages(root), root, version: "9.8.7" });

	relinkDocs(root, result.packages);

	assert.deepEqual(result.deleted, ["libs/auth", "tools/nx-plugin"]);
	assert.deepEqual(result.installed, ["@s/auth", "@s/nx-plugin"]);
	assert.ok(!existsSync(join(root, "libs")));
	assert.deepEqual(readJson(root, "services/api/package.json").dependencies, { "@s/auth": "catalog:", zod: "catalog:" });
	assert.deepEqual(readJson(root, "package.json").devDependencies, { "@s/nx-plugin": "catalog:", zod: "catalog:" });
	assert.equal(
		read(root, "pnpm-workspace.yaml"),
		'packages:\n  - "services/*"\n\ncatalog:\n  "@s/auth": 9.8.7\n  "@s/nx-plugin": 9.8.7\n  zod: ^4.0.0\n'
	);
	assert.equal(
		read(root, "services/api/README.md"),
		"[auth](https://www.npmjs.com/package/@s/auth), `@s/auth`, [main](src/main.ts) and `zod`.\n"
	);
	assert.deepEqual(readJson(root, "tsconfig.json").references, [{ path: "./services/api" }]);
	assert.deepEqual(readJson(root, ".fallowrc.json").boundaries, {
		rules: [{ allow: ["services"], from: "services" }],
		zones: [{ name: "services", patterns: ["services/*/src/**"] }],
	});
});

test("a version the registry does not have is named, and another error is not swallowed", () => {
	const bin = folder();
	writeFileSync(
		join(bin, "npm"),
		'#!/bin/sh\ncase "$2" in @s/auth@1.0.0) echo 1.0.0;; @s/broken@*) echo E500 >&2; exit 1;; *) echo E404 >&2; exit 1;; esac\n',
		{ mode: 0o755 }
	);
	const path = process.env.PATH;
	process.env.PATH = `${bin}:${path}`;
	try {
		assert.deepEqual(missingFromRegistry([{ name: "@s/auth" }, { name: "@s/other" }], "1.0.0"), ["@s/other"]);
		assert.throws(() => missingFromRegistry([{ name: "@s/broken" }], "1.0.0"), E500);
	} finally {
		process.env.PATH = path;
	}
});
