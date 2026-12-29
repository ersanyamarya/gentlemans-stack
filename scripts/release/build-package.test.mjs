import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "build-package.mjs");
const made = [];

const WORKSPACE = `packages:
  - "packages/*"

catalog:
  # a comment
  "@opentelemetry/api": ^1.9.0
  "@orpc/contract": ^1.2.3
  "@orpc/server": ^1.2.3
  firebase-admin: ^14.0.0
  ioredis: ^5.0.0
  left-pad: "^1.3.0" # trailing comment

overrides:
  left-pad: 0.0.1
`;

const write = (root, file, text) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), typeof text === "string" ? text : JSON.stringify(text));
};

/** A workspace with a library that depends on another one, and the files a build copies. */
const makeWorkspace = ({ files = {}, manifest = {} } = {}) => {
	const root = mkdtempSync(join(tmpdir(), "build-package-test-"));
	made.push(root);
	write(root, "pnpm-workspace.yaml", WORKSPACE);
	write(root, "LICENSE", "MIT");
	write(root, "tsconfig.base.json", { compilerOptions: { strict: true, target: "es2022" } });
	write(root, "packages/util/package.json", { name: "@s/util", version: "3.4.5" });
	const lib = {
		"package.json": {
			dependencies: {
				"@orpc/server": "catalog:",
				"@s/util": "workspace:*",
				"firebase-admin": "catalog:",
				ioredis: "catalog:",
				"left-pad": "catalog:",
			},
			description: "A library",
			exports: {
				".": { default: "./src/index.ts", import: "./src/index.ts", types: "./src/index.ts" },
				"./*": "./src/sub/*.ts",
				"./package.json": "./package.json",
			},
			name: "@s/lib",
			version: "1.0.0",
			...manifest,
		},
		"CHANGELOG.md": "# Changelog",
		"README.md": "# lib",
		"src/folder/index.ts": "export const folder = 1;\n",
		"src/index.ts": [
			'import { file } from "./file";',
			'export * from "./folder";',
			"export const both = file + 1;",
			'export type Lazy = import("./file").Named;',
			'export const load = () => import("./sub/extra");',
			"",
		].join("\n"),
		"src/file.spec.ts": 'throw new Error("a spec must not be built");\n',
		"src/file.ts": "export const file = 1;\nexport type Named = { a: 1 };\n",
		"src/sub/extra.ts": "export const extra = 2;\n",
		...files,
	};
	for (const [file, text] of Object.entries(lib)) {
		write(root, `packages/lib/${file}`, text);
	}
	return root;
};

const build = (root, ...args) => spawnSync("node", [script, "packages/lib", ...args], { cwd: root, encoding: "utf8" });
const out = (root, file) => readFileSync(join(root, "packages/lib/dist-npm", file), "utf8");

after(() => {
	for (const root of made) {
		rmSync(root, { force: true, recursive: true });
	}
});

test("--help prints the usage and exits 0", () => {
	const result = spawnSync("node", [script, "--help"], { encoding: "utf8" });
	assert.equal(result.status, 0);
	assert.ok(result.stdout.includes("Usage: node scripts/release/build-package.mjs"), result.stdout);
});

test("no package directory is an error", () => {
	assert.equal(spawnSync("node", [script], { encoding: "utf8" }).status, 1);
});

test("the build loads in plain Node, with file, folder, type and dynamic imports", () => {
	const root = makeWorkspace();
	const result = build(root);
	assert.equal(result.status, 0, result.stderr);
	const loaded = execFileSync(
		"node",
		[
			"--input-type=module",
			"-e",
			'const lib = await import("./packages/lib/dist-npm/dist/index.js"); console.log(lib.both, lib.folder, (await lib.load()).extra)',
		],
		{ cwd: root, encoding: "utf8" }
	);
	assert.equal(loaded.trim(), "2 1 2");
	assert.ok(out(root, "dist/index.d.ts").includes('import("./file.js")'), out(root, "dist/index.d.ts"));
	assert.ok(out(root, "dist/index.d.ts").includes('from "./folder/index.js"'), out(root, "dist/index.d.ts"));
	assert.ok(!existsSync(join(root, "packages/lib/dist-npm/dist/file.spec.js")));
	assert.ok(!existsSync(join(root, "packages/lib/tsconfig.npm-build.tmp.json")));
});

test("the manifest has concrete ranges, peers and published paths", () => {
	const root = makeWorkspace();
	assert.equal(build(root).status, 0);
	const manifest = JSON.parse(out(root, "package.json"));
	assert.deepEqual(manifest.dependencies, { "@s/util": "^3.4.5", "left-pad": "^1.3.0" });
	assert.deepEqual(manifest.peerDependencies, {
		"@opentelemetry/api": "^1.9.0",
		"@orpc/server": "^1.2.3",
		"firebase-admin": "^14.0.0",
		ioredis: "^5.0.0",
	});
	assert.deepEqual(manifest.peerDependenciesMeta, {
		"@opentelemetry/api": { optional: true },
		"firebase-admin": { optional: true },
	});
	assert.deepEqual(manifest.exports, {
		".": { default: "./dist/index.js", types: "./dist/index.d.ts" },
		"./*": { default: "./dist/sub/*.js", types: "./dist/sub/*.d.ts" },
		"./package.json": "./package.json",
	});
	assert.equal(manifest.type, "module");
	assert.equal(manifest.version, "1.0.0");
	assert.equal(manifest.private, undefined);
	assert.equal(manifest.repository.directory, "packages/lib");
	assert.equal(out(root, "LICENSE"), "MIT");
});

test("a package with only @orpc/contract still names the optional peer its types import", () => {
	const root = makeWorkspace({ manifest: { dependencies: { "@orpc/contract": "catalog:", "@s/util": "workspace:*" } } });
	assert.equal(build(root).status, 0);
	const manifest = JSON.parse(out(root, "package.json"));
	assert.deepEqual(manifest.peerDependencies, { "@opentelemetry/api": "^1.9.0" });
	assert.deepEqual(manifest.peerDependenciesMeta, { "@opentelemetry/api": { optional: true } });
});

test("ioredis is optional for a package that only uses its types", () => {
	const root = makeWorkspace({ manifest: { name: "@gentlemans-stack/cache" } });
	assert.equal(build(root).status, 0);
	assert.deepEqual(JSON.parse(out(root, "package.json")).peerDependenciesMeta.ioredis, { optional: true });
});

test("--version sets the package version and the ranges on workspace packages", () => {
	const root = makeWorkspace();
	assert.equal(build(root, "--version", "1.3.0-rc.0").status, 0);
	const manifest = JSON.parse(out(root, "package.json"));
	assert.equal(manifest.version, "1.3.0-rc.0");
	assert.equal(manifest.dependencies["@s/util"], "^1.3.0-rc.0");
});

test("an import that resolves to nothing in the output fails the build", () => {
	const root = makeWorkspace({
		files: {
			"src/index.ts": 'import type { Shape } from "./shape";\nexport const read = (shape: Shape) => shape.a;\n',
			"src/shape.d.ts": "export type Shape = { a: number };\n",
		},
	});
	const result = build(root);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("imports ./shape, which resolves to nothing"), result.stderr);
});

test("an export outside src is refused", () => {
	const root = makeWorkspace({ manifest: { exports: { ".": "./index.js" } } });
	const result = build(root);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("only TypeScript files under ./src"), result.stderr);
});

test("a missing catalog entry is refused", () => {
	const root = makeWorkspace({ manifest: { dependencies: { "not-listed": "catalog:" } } });
	const result = build(root);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("has no entry in pnpm-workspace.yaml"), result.stderr);
});

test("an import of a package the manifest does not list fails the build", () => {
	const root = makeWorkspace({
		files: { "src/index.ts": 'import { x } from "unlisted/sub";\nexport const y = x;\n' },
	});
	write(root, "node_modules/unlisted/sub.d.ts", "export declare const x: string;\n");
	const result = build(root);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("imports unlisted/sub, but package.json lists no such dependency"), result.stderr);
});

test("declarations ship the @types of what they import, as an optional peer for React", () => {
	const root = makeWorkspace({
		files: {
			"src/index.ts":
				'import type { A } from "mailer";\nimport type { B } from "react";\nexport const pick = (a: A, b: B) => [a, b];\n',
			"tsconfig.lib.json": '{ "extends": "../../tsconfig.base.json", "compilerOptions": { "lib": ["es2022", "dom"] } }',
		},
		manifest: {
			dependencies: { mailer: "^1.0.0", react: "^19.0.0" },
			devDependencies: { "@types/mailer": "^2.0.0", "@types/react": "^19.1.0" },
		},
	});
	write(root, "node_modules/@types/mailer/index.d.ts", "export type A = { a: 1 };\n");
	write(root, "node_modules/@types/react/index.d.ts", "export type B = { b: 1 };\n");
	const result = build(root);
	assert.equal(result.status, 0, result.stderr);
	const manifest = JSON.parse(out(root, "package.json"));
	assert.deepEqual(manifest.dependencies, { "@types/mailer": "^2.0.0", mailer: "^1.0.0" });
	assert.deepEqual(manifest.peerDependencies, { "@types/react": "^19.1.0", react: "^19.0.0" });
	assert.deepEqual(manifest.peerDependenciesMeta, { "@types/react": { optional: true } });
});

/** A workspace whose library has no TypeScript and lists what to publish in `npmCopy`. */
const makeCopyWorkspace = ({ manifest = {}, runner = 'import "../lib/help.mjs";\n' } = {}) =>
	makeWorkspace({
		files: { "bin/run.mjs": runner },
		manifest: {
			bin: { run: "bin/run.mjs" },
			dependencies: {},
			exports: { "./package.json": "./package.json" },
			npmCopy: [
				{ files: ["bin/run.mjs"], from: "." },
				{ files: ["lib/help.mjs"], from: "../.." },
			],
			...manifest,
		},
	});

test("npmCopy files are published as they are, keeping their paths", () => {
	const root = makeCopyWorkspace();
	write(root, "lib/help.mjs", "export const help = 1;\n");
	const result = build(root);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(out(root, "lib/help.mjs"), "export const help = 1;\n");
	const manifest = JSON.parse(out(root, "package.json"));
	assert.deepEqual(manifest.bin, { run: "bin/run.mjs" });
	assert.deepEqual(manifest.exports, { "./package.json": "./package.json" });
	assert.deepEqual(manifest.files, ["bin", "lib", "CHANGELOG.md", "LICENSE", "README.md"]);
});

test("a CSS @import written in a copied script is not taken for a module", () => {
	const root = makeCopyWorkspace({ runner: "export const css = '@import \"./tokens.css\"';\n" });
	write(root, "lib/help.mjs", "export const help = 1;\n");
	assert.equal(build(root).status, 0);
});

test("a copied module that imports a file left out fails the build", () => {
	const root = makeCopyWorkspace({ runner: 'import "./missing.mjs";\n' });
	write(root, "lib/help.mjs", "export const help = 1;\n");
	const result = build(root);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes('bin/run.mjs imports ./missing.mjs, which is not in "npmCopy"'), result.stderr);
});

test("a copied module that imports an unlisted package fails the build", () => {
	const root = makeCopyWorkspace({ runner: 'import "unlisted";\n' });
	write(root, "lib/help.mjs", "export const help = 1;\n");
	const result = build(root);
	assert.equal(result.status, 1);
	assert.ok(result.stderr.includes("bin/run.mjs imports unlisted, but package.json lists no such dependency"), result.stderr);
});

test("an npmCopy glob copies what matches and leaves out the ! entries", () => {
	const root = makeCopyWorkspace({
		manifest: { npmCopy: [{ files: ["bin/run.mjs", "gen/**/*", "!gen/**/*.spec.js"], from: "." }] },
		runner: "export {};\n",
	});
	write(root, "packages/lib/gen/a/index.js", "module.exports = {};\n");
	write(root, "packages/lib/gen/a/index.spec.js", "test\n");
	write(root, "packages/lib/gen/a/files/x.template", "x\n");
	const result = build(root);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(out(root, "gen/a/files/x.template"), "x\n");
	assert.equal(existsSync(join(root, "packages/lib/dist-npm/gen/a/index.spec.js")), false);
});

test("a CommonJS package keeps its type and generators, gets the catalog, and has its require() calls checked", () => {
	const manifest = {
		generators: "./generators.json",
		npmCatalog: "gen/versions.json",
		npmCopy: [{ files: ["gen/index.js"], from: "." }],
		npmType: "commonjs",
	};
	const root = makeCopyWorkspace({ manifest });
	// The `import` line is inside a template, so it is not an import of this package.
	write(root, "packages/lib/gen/index.js", 'const { join } = require("node:path");\nconst t = `\nimport "templated";\n`;\n');
	const result = build(root);
	assert.equal(result.status, 0, result.stderr);
	const published = JSON.parse(out(root, "package.json"));
	assert.equal(published.type, "commonjs");
	assert.equal(published.generators, "./generators.json");
	assert.equal(JSON.parse(out(root, "gen/versions.json"))["left-pad"], "^1.3.0");

	write(root, "packages/lib/gen/index.js", 'require("unlisted");\n');
	const failed = build(root);
	assert.equal(failed.status, 1);
	assert.ok(failed.stderr.includes("gen/index.js imports unlisted"), failed.stderr);
});

test("an exact @nx peer is published as a caret range, and another range is left alone", () => {
	const root = makeWorkspace({ manifest: { peerDependencies: { "@nx/devkit": "23.1.2", "@nx/js": "~23.1.0" } } });
	const result = build(root);
	assert.equal(result.status, 0, result.stderr);
	const { peerDependencies } = JSON.parse(out(root, "package.json"));
	assert.equal(peerDependencies["@nx/devkit"], "^23.1.2");
	assert.equal(peerDependencies["@nx/js"], "~23.1.0");
});
