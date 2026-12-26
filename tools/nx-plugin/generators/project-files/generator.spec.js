const assert = require("node:assert/strict");
const { existsSync, readdirSync, readFileSync } = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { projectFilesGenerator } = require("./generator");

const UNKNOWN_SKILL = /Unknown skill nope/u;
const BAD_ORG_ID = /reverse-domain/u;
const STACK_ONLY =
	/todo|workspace-(?:model|contracts|domain)|iam-service|(?<![\w-])libs\/|sync-from-stack|check:mutations|docs\/(?:errors|scripts|adding)/iu;
// require.resolve, not __dirname: the lint fixer rewrites __dirname to import.meta.dirname, which a CommonJS spec cannot use.
const HERE = path.dirname(require.resolve("./generator.js"));
const ROOT = path.join(HERE, "../../../..");

const createProject = () => {
	const tree = createTreeWithEmptyWorkspace();
	tree.write("package.json", '{"name":"@acme/source","devDependencies":{}}\n');
	tree.write("apps/shop/pubspec.yaml", "name: shop\n");
	return tree;
};
const read = (tree, file) => tree.read(file, "utf8");

describe("projectFilesGenerator", () => {
	it("writes the editor, lint, config, analysis and skill files once", () => {
		const tree = createProject();
		projectFilesGenerator(tree, { orgId: "com.acme" });

		assert.ok(tree.exists(".editorconfig"));
		assert.ok(read(tree, "biome.jsonc").includes('"@gentlemans-stack/biome-config"'));
		assert.ok(read(tree, "biome.jsonc").includes('"!apps/*/ios",\n\t\t\t"!apps/shop",'));
		assert.deepEqual(JSON.parse(read(tree, "gentlemans-stack.config.json")), {
			defaultApp: "shop",
			orgId: "com.acme",
			scope: "@acme",
		});
		assert.ok(read(tree, "apps/shop/analysis_options.yaml").includes("include: package:lint/strict.yaml"));
		assert.ok(tree.exists(".claude/skills/api-endpoints/scripts/check-openapi.py"));
		assert.ok(tree.exists(".claude/skills/script-writer/references/script-template.md"));
		assert.ok(JSON.parse(read(tree, "package.json")).devDependencies["@gentlemans-stack/biome-config"]);
	});

	it("never overwrites an edited file, and changes nothing on a second run", () => {
		const tree = createProject();
		projectFilesGenerator(tree, {});
		tree.write(".editorconfig", "mine\n");
		tree.write(".claude/skills/app-errors/SKILL.md", "mine\n");
		const before = tree.listChanges().map((change) => [change.path, String(change.content)]);

		projectFilesGenerator(tree, {});

		assert.deepEqual(
			tree.listChanges().map((change) => [change.path, String(change.content)]),
			before
		);
		assert.equal(read(tree, ".editorconfig"), "mine\n");
		assert.equal(read(tree, ".claude/skills/app-errors/SKILL.md"), "mine\n");
	});

	it("copies only the chosen skills and rejects bad options before writing", () => {
		const tree = createProject();
		projectFilesGenerator(tree, { skills: "app-errors" });
		assert.deepEqual(tree.children(".claude/skills"), ["app-errors"]);

		const none = createProject();
		projectFilesGenerator(none, { skills: "none" });
		assert.ok(!none.exists(".claude/skills"));

		assert.throws(() => projectFilesGenerator(createProject(), { skills: "nope" }), UNKNOWN_SKILL);
		assert.throws(() => projectFilesGenerator(createProject(), { orgId: "nodots" }), BAD_ORG_ID);
	});

	it("bundles skills that name nothing only the stack has", () => {
		const tree = createProject();
		projectFilesGenerator(tree, {});
		const files = tree
			.listChanges()
			.map((change) => change.path)
			.filter((file) => file.startsWith(".claude/skills/"));

		assert.equal(tree.children(".claude/skills").length, 8);
		assert.deepEqual(
			files.filter((file) => STACK_ONLY.test(read(tree, file))),
			[]
		);
	});

	// A project that synced the generators may not hold the stack's own copies.
	const skills = path.join(ROOT, ".claude/skills");
	it("keeps the copies in step with the stack's", { skip: !existsSync(path.join(ROOT, "apps/todo-mobile")) }, () => {
		const bundled = path.join(HERE, "files/skills");
		for (const skill of readdirSync(bundled)) {
			const stack = readFileSync(path.join(skills, skill, "SKILL.md"), "utf8");
			const copy = readFileSync(path.join(bundled, skill, "SKILL.md.template"), "utf8");
			assert.equal(copy.split("\n")[1], stack.split("\n")[1], `${skill}: the name differs`);
		}
		const script = "api-endpoints/scripts/check-openapi.py";
		assert.equal(readFileSync(path.join(bundled, script), "utf8"), readFileSync(path.join(skills, script), "utf8"));
		assert.equal(
			readFileSync(path.join(HERE, "files/editorconfig"), "utf8"),
			readFileSync(path.join(ROOT, ".editorconfig"), "utf8")
		);
		const options = readFileSync(path.join(ROOT, "apps/todo-mobile/analysis_options.yaml"), "utf8");
		const copy = readFileSync(path.join(HERE, "files/analysis_options.yaml"), "utf8");
		assert.equal(copy.slice(copy.indexOf("include:")), options.slice(options.indexOf("include:")));
	});
});
