import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toCatalogRanges } from "./package-ranges.mjs";

describe("toCatalogRanges", () => {
	it("replaces workspace: ranges with catalog: for published names across all dependency fields", () => {
		const manifest = {
			dependencies: {
				"@gentlemans-stack/auth": "workspace:*",
				zod: "^4.0.0",
			},
			devDependencies: {
				"@gentlemans-stack/test-kit": "workspace:^",
				vitest: "^3.0.0",
			},
			name: "example",
			optionalDependencies: {
				"@gentlemans-stack/opt": "workspace:~",
			},
			peerDependencies: {
				"@gentlemans-stack/core": "workspace:*",
			},
			version: "1.0.0",
		};
		const publishedNames = [
			"@gentlemans-stack/auth",
			"@gentlemans-stack/test-kit",
			"@gentlemans-stack/core",
			"@gentlemans-stack/opt",
		];

		const result = toCatalogRanges(manifest, publishedNames);

		assert.deepEqual(result, {
			dependencies: {
				"@gentlemans-stack/auth": "catalog:",
				zod: "^4.0.0",
			},
			devDependencies: {
				"@gentlemans-stack/test-kit": "catalog:",
				vitest: "^3.0.0",
			},
			name: "example",
			optionalDependencies: {
				"@gentlemans-stack/opt": "catalog:",
			},
			peerDependencies: {
				"@gentlemans-stack/core": "catalog:",
			},
			version: "1.0.0",
		});
	});

	it("accepts any iterable for publishedNames", () => {
		const manifest = {
			dependencies: {
				"@gentlemans-stack/auth": "workspace:*",
			},
		};
		const published = new Set(["@gentlemans-stack/auth"]);

		const result = toCatalogRanges(manifest, published);

		assert.deepEqual(result.dependencies, {
			"@gentlemans-stack/auth": "catalog:",
		});
	});

	it("keeps workspace: ranges for unpublished names and non-workspace ranges for published names", () => {
		const manifest = {
			dependencies: {
				"@gentlemans-stack/auth": "^1.2.3",
				"@gentlemans-stack/private": "workspace:*",
				zod: "^4.0.0",
			},
		};

		const result = toCatalogRanges(manifest, ["@gentlemans-stack/auth"]);

		assert.deepEqual(result.dependencies, {
			"@gentlemans-stack/auth": "^1.2.3",
			"@gentlemans-stack/private": "workspace:*",
			zod: "^4.0.0",
		});
	});

	it("preserves all other fields and exact key order", () => {
		const manifest = {
			name: "example",
			private: true,
			dependencies: {
				z: "workspace:*",
				a: "^1.0.0",
				m: "workspace:^",
			},
			scripts: {
				test: "node --test",
			},
		};

		const result = toCatalogRanges(manifest, ["z", "m"]);

		assert.deepEqual(Object.keys(result), ["name", "private", "dependencies", "scripts"]);
		assert.deepEqual(Object.keys(result.dependencies), ["z", "a", "m"]);
		assert.deepEqual(result.scripts, { test: "node --test" });
		assert.equal(result.private, true);
	});

	it("does not mutate the input manifest or its dependency objects", () => {
		const manifest = {
			dependencies: {
				"@gentlemans-stack/auth": "workspace:*",
			},
			devDependencies: {
				"@gentlemans-stack/dev": "workspace:^",
			},
		};
		const snapshot = structuredClone(manifest);

		const result = toCatalogRanges(manifest, ["@gentlemans-stack/auth", "@gentlemans-stack/dev"]);

		assert.notEqual(result, manifest);
		assert.notEqual(result.dependencies, manifest.dependencies);
		assert.notEqual(result.devDependencies, manifest.devDependencies);
		assert.deepEqual(manifest, snapshot);
	});

	it("keeps missing dependency fields missing", () => {
		const manifest = {
			dependencies: {
				"@gentlemans-stack/auth": "workspace:*",
			},
			name: "example",
		};

		const result = toCatalogRanges(manifest, ["@gentlemans-stack/auth"]);

		assert.equal("devDependencies" in result, false);
		assert.equal("peerDependencies" in result, false);
		assert.equal("optionalDependencies" in result, false);
	});
});
