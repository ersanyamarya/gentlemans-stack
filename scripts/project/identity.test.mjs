import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { applyIdentity, IDENTITIES, identityPlan } from "./lib/identity.mjs";
import { dropSection } from "./lib/plan.mjs";
import { dropUnusedDependencies } from "./lib/unused-dependencies.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MISSING_PATH = /no one/u;
const MISSING_TEXT = /index\.ts has no "\.\/one"/u;
const roots = [];
after(() => {
	for (const root of roots) {
		rmSync(root, { force: true, recursive: true });
	}
});

const fixture = (files) => {
	const root = mkdtempSync(join(tmpdir(), "identity-"));
	roots.push(root);
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), content);
	}
	return root;
};
const read = (root, path) => readFileSync(join(root, path), "utf8");

const PLAN = {
	candidates: [],
	edits: [{ file: "index.ts", from: '"./one"', to: '"./two"' }],
	paths: ["one"],
};

describe("applyIdentity", () => {
	it("deletes the listed paths and makes the edits", () => {
		const root = fixture({ "index.ts": 'export * from "./one";\n', "one/a.ts": "a", "two/b.ts": "b" });

		const result = applyIdentity({ plan: PLAN, root });

		assert.equal(existsSync(join(root, "one")), false);
		assert.equal(existsSync(join(root, "two/b.ts")), true);
		assert.equal(read(root, "index.ts"), 'export * from "./two";\n');
		assert.deepEqual(result, { deleted: ["one"], edited: ["index.ts"] });
	});

	it("fails on a missing path and writes nothing", () => {
		const root = fixture({ "index.ts": 'export * from "./one";\n' });

		assert.throws(() => applyIdentity({ plan: PLAN, root }), MISSING_PATH);
		assert.equal(read(root, "index.ts"), 'export * from "./one";\n');
	});

	it("fails on text that is no longer there and writes nothing", () => {
		const root = fixture({ "index.ts": "export {};\n", "one/a.ts": "a" });

		assert.throws(() => applyIdentity({ plan: PLAN, root }), MISSING_TEXT);
		assert.equal(existsSync(join(root, "one/a.ts")), true);
	});

	it("writes nothing when only asked to check", () => {
		const root = fixture({ "index.ts": 'export * from "./one";\n', "one/a.ts": "a" });

		applyIdentity({ plan: PLAN, root, write: false });

		assert.equal(existsSync(join(root, "one/a.ts")), true);
		assert.equal(read(root, "index.ts"), 'export * from "./one";\n');
	});

	it("keeps a shell comment in a code block inside the section it drops", () => {
		const text = "## Gone\n\n```bash\n# not a heading\nrun\n```\n\n### Also gone\n\n## Kept\n";

		assert.equal(dropSection("## Gone")(text), "## Kept\n");
	});

	// The stack must match its own list; a project made from it no longer has both methods, and loses this file.
	for (const identity of IDENTITIES) {
		it(`finds every path and text of the ${identity} list in this repository`, () => {
			assert.doesNotThrow(() => applyIdentity({ plan: identityPlan(identity), root: REPO, write: false }));
		});
	}
});

describe("dropUnusedDependencies", () => {
	const files = ["package.json", "a/package.json", "gone/package.json"];
	const project = () =>
		fixture({
			".fallowrc.json": '{\n  "ignoreDependencies": [\n    "kept",\n    "unused"\n  ]\n}\n',
			"a/package.json": '{ "dependencies": { "kept": "catalog:" } }',
			"package.json": '{ "devDependencies": { "kept": "catalog:", "unused": "catalog:" } }',
			"patches/unused.patch": "patch",
			"pnpm-workspace.yaml":
				'catalog:\n  kept: ^1\n  unused: ^1\nallowBuilds:\n  "unused": true\npatchedDependencies:\n  unused@1: patches/unused.patch\n',
		});

	it("removes an unused candidate from every place, with its patch", () => {
		const root = project();

		const result = dropUnusedDependencies({ candidates: ["kept", "unused"], files, root });

		assert.deepEqual(JSON.parse(read(root, "package.json")).devDependencies, { kept: "catalog:" });
		assert.equal(read(root, "pnpm-workspace.yaml"), "catalog:\n  kept: ^1\nallowBuilds:\npatchedDependencies:\n");
		assert.deepEqual(JSON.parse(read(root, ".fallowrc.json")).ignoreDependencies, ["kept"]);
		assert.equal(existsSync(join(root, "patches/unused.patch")), false);
		assert.deepEqual(result.deleted, ["patches/unused.patch"]);
		assert.deepEqual(result.edited, ["package.json", "pnpm-workspace.yaml", ".fallowrc.json"]);
	});

	it("changes nothing when another package still uses the candidate", () => {
		const root = project();

		assert.deepEqual(dropUnusedDependencies({ candidates: ["kept"], files, root }), { deleted: [], edited: [] });
	});
});
