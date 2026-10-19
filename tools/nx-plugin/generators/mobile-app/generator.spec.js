const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { mobileAppGenerator } = require("./generator");

const LOWERCASE_ERROR = /lowercase/;
const REVERSE_DOMAIN_ERROR = /reverse-domain/;
const EXISTS_ERROR = /already exists/;
const PLATFORM_ERROR = /platforms must be/;
const PLATFORM_TARGET = /^build-(apk|ios|macos|web)$/;

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

describe("mobileAppGenerator", () => {
	it("writes a themed Flutter app and an Nx project.json", async () => {
		const tree = createTreeWithEmptyWorkspace();
		tree.write(".fallowrc.json", '{"ignorePatterns":[]}\n');
		const callback = await mobileAppGenerator(tree, { name: "todo-mobile", skipFlutter: true });

		assert.deepEqual(readJson(tree, ".fallowrc.json").ignorePatterns, ["apps/todo-mobile"]);

		const project = readJson(tree, "apps/todo-mobile/project.json");
		assert.equal(project.name, "todo-mobile");
		assert.equal(project.sourceRoot, "apps/todo-mobile/lib");
		assert.deepEqual(project.tags, ["type:app", "platform:flutter"]);
		assert.deepEqual(project.implicitDependencies, ["design-tokens"]);
		assert.equal(project.targets.analyze.options.cwd, "{projectRoot}");

		const pubspec = tree.read("apps/todo-mobile/pubspec.yaml", "utf8");
		assert.ok(pubspec.startsWith("name: todo_mobile\n"));
		assert.ok(pubspec.includes("assets/fonts/Inter-Bold.ttf"));

		assert.ok(tree.read("apps/todo-mobile/lib/main.dart", "utf8").includes("runApp(const TodoMobileApp())"));
		assert.ok(tree.exists("apps/todo-mobile/lib/core/theme/app_theme.dart"));
		assert.ok(tree.exists("apps/todo-mobile/lib/features/design_tokens/design_tokens_screen.dart"));
		assert.ok(tree.read("apps/todo-mobile/lib/app.dart", "utf8").includes("routerConfig: appRouter"));
		assert.ok(tree.read("apps/todo-mobile/lib/core/router/app_router.dart", "utf8").includes("path: AppRoutes.designTokens"));
		assert.ok(
			tree.read("apps/todo-mobile/lib/core/logging/app_logger.dart", "utf8").includes("final Logger appLog = Logger('app');")
		);
		assert.ok(tree.read("apps/todo-mobile/lib/main.dart", "utf8").includes("initLogging();"));
		assert.ok(
			tree.read("apps/todo-mobile/test/logging_test.dart", "utf8").includes("package:todo_mobile/core/logging/app_logger.dart")
		);
		assert.ok(tree.read("apps/todo-mobile/test/widget_test.dart", "utf8").includes("package:todo_mobile/app.dart"));
		assert.equal(callback, undefined);
	});

	it("adds a build target per platform and the opt-in targets", async () => {
		const tree = createTreeWithEmptyWorkspace();
		tree.write(".fallowrc.json", '{"ignorePatterns":[]}\n');
		await mobileAppGenerator(tree, {
			codegen: true,
			name: "demo",
			platforms: "android,web",
			skipFlutter: true,
			syncApi: true,
		});

		const { targets } = readJson(tree, "apps/demo/project.json");
		assert.deepEqual(
			Object.keys(targets)
				.filter((name) => PLATFORM_TARGET.test(name))
				.sort(),
			["build-apk", "build-web"]
		);
		assert.equal(targets["build-apk"].command, "flutter build apk");
		assert.equal(targets["build-web"].command, "flutter build web");
		assert.equal(targets["sync-api"].command, "node scripts/flutter/sync-api-schema.mjs {projectName} {args}");
		assert.equal(targets.codegen.command, "node scripts/flutter/codegen.mjs {projectName} {args}");
	});

	it("adds generate-assets only when asked for", async () => {
		const tree = createTreeWithEmptyWorkspace();
		tree.write(".fallowrc.json", '{"ignorePatterns":[]}\n');
		await mobileAppGenerator(tree, { generateAssets: true, name: "demo", skipFlutter: true });
		const { targets } = readJson(tree, "apps/demo/project.json");
		assert.equal(targets["generate-assets"].command, "node scripts/flutter/generate-assets.mjs {projectName} {args}");
		const plain = createTreeWithEmptyWorkspace();
		plain.write(".fallowrc.json", '{"ignorePatterns":[]}\n');
		await mobileAppGenerator(plain, { name: "demo", skipFlutter: true });
		assert.equal(readJson(plain, "apps/demo/project.json").targets["generate-assets"], undefined);
	});

	it("leaves the opt-in targets out by default", async () => {
		const tree = createTreeWithEmptyWorkspace();
		await mobileAppGenerator(tree, { name: "demo", skipFlutter: true });

		const { targets } = readJson(tree, "apps/demo/project.json");
		assert.deepEqual(
			Object.keys(targets)
				.filter((name) => PLATFORM_TARGET.test(name))
				.sort(),
			["build-apk", "build-ios"]
		);
		assert.equal(targets["sync-api"], undefined);
		assert.equal(targets.codegen, undefined);
	});

	it("rejects an unknown platform", async () => {
		const tree = createTreeWithEmptyWorkspace();
		await assert.rejects(mobileAppGenerator(tree, { name: "demo", platforms: "ios,linux", skipFlutter: true }), PLATFORM_ERROR);
	});

	it("returns a post-generation callback unless skipFlutter is set", async () => {
		const tree = createTreeWithEmptyWorkspace();
		const callback = await mobileAppGenerator(tree, { name: "demo" });
		assert.equal(typeof callback, "function");
	});

	it("rejects invalid names and organizations", async () => {
		const tree = createTreeWithEmptyWorkspace();
		await assert.rejects(mobileAppGenerator(tree, { name: "Bad_Name", skipFlutter: true }), LOWERCASE_ERROR);
		await assert.rejects(mobileAppGenerator(tree, { name: "demo", orgId: "nodots", skipFlutter: true }), REVERSE_DOMAIN_ERROR);
	});

	it("rejects an app root that already exists", async () => {
		const tree = createTreeWithEmptyWorkspace();
		await mobileAppGenerator(tree, { name: "demo", skipFlutter: true });
		await assert.rejects(mobileAppGenerator(tree, { name: "demo", skipFlutter: true }), EXISTS_ERROR);
	});
});
