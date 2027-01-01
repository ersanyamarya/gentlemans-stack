const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { delimiter, join } = require("node:path");
const PACKAGE_IMPORT = /^import '(?<uri>package:[^']+)'/gmu;
const FIXED_THEME = /themeMode:\s*ThemeMode\.(?<theme>light|dark)\b/u;
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { addPlistLocales, mobileAppGenerator } = require("./generator");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");

const LOWERCASE_ERROR = /lowercase/u;
const REVERSE_DOMAIN_ERROR = /reverse-domain/u;
const EXISTS_ERROR = /already exists/u;
const PLATFORM_ERROR = /platforms must be/u;
const PLATFORM_TARGET = /^build-(?:apk|ios|macos|web)$/u;

const readJson = (tree, path) => JSON.parse(tree.read(path, "utf8"));

const createStackTree = () => seedStackWorkspace(createTreeWithEmptyWorkspace());

describe("mobileAppGenerator", () => {
	it("writes a themed Flutter app and an Nx project.json", async () => {
		const tree = createStackTree();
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

		const main = tree.read("apps/todo-mobile/lib/main.dart", "utf8");
		assert.ok(main.includes("UncontrolledProviderScope("));
		assert.ok(main.includes("child: const TodoMobileApp()"));
		assert.ok(main.includes("startSyncOrOffer("));
		assert.ok(pubspec.includes("hive_ce_flutter:"));
		assert.ok(tree.exists("apps/todo-mobile/lib/core/theme/app_theme.dart"));
		assert.ok(tree.exists("apps/todo-mobile/lib/features/design_tokens/design_tokens_screen.dart"));
		assert.ok(tree.read("apps/todo-mobile/lib/app.dart", "utf8").includes("routerConfig: ref.watch(routerProvider)"));
		assert.ok(tree.read("apps/todo-mobile/lib/core/router/app_router.dart", "utf8").includes("path: AppRoutes.designTokens"));
		assert.ok(
			tree.read("apps/todo-mobile/lib/core/logging/app_logger.dart", "utf8").includes("final Logger appLog = Logger('app');")
		);
		assert.ok(tree.read("apps/todo-mobile/lib/main.dart", "utf8").includes("initLogging();"));
		assert.ok(
			tree.read("apps/todo-mobile/test/logging_test.dart", "utf8").includes("package:todo_mobile/core/logging/app_logger.dart")
		);
		assert.ok(tree.read("apps/todo-mobile/test/support/test_app.dart", "utf8").includes("package:todo_mobile/app.dart"));
		assert.equal(callback, undefined);
	});

	// flutter analyze fails on relative imports under lib and on unsorted ones, and where the app's package sorts depends on its name.
	it("imports by package, in alphabetical order, whatever the app is called", async () => {
		const names = ["aaa", "zed"];
		const trees = names.map(() => createStackTree());
		await Promise.all(
			names.map((name, index) => {
				trees[index].write(".fallowrc.json", '{"ignorePatterns":[]}\n');
				return mobileAppGenerator(trees[index], { name, skipFlutter: true });
			})
		);
		for (const [index, name] of names.entries()) {
			const tree = trees[index];
			const files = ["lib/main.dart", "lib/core/router/app_router.dart", "integration_test/capture_app.dart"];

			for (const file of files) {
				const source = tree.read(`apps/${name}/${file}`, "utf8");
				const uris = [...source.matchAll(PACKAGE_IMPORT)].map((match) => match.groups.uri);

				assert.deepEqual(uris, [...uris].sort(), `${name}: ${file}`);
				assert.ok(
					uris.some((uri) => uri.startsWith(`package:${name}/`)),
					`${name}: ${file}`
				);
				assert.ok(!source.includes("import '../"), `${name}: ${file}`);
			}
			// The app follows the saved choice, by default the system: the capture harness may set themeMode, the app never fixes one.
			const app = tree.read(`apps/${name}/lib/app.dart`, "utf8");
			assert.ok(app.includes("themeMode: themeMode ?? ref.watch(themeModeProvider),"));
			assert.ok(!FIXED_THEME.test(app));
		}
	});

	it("deploys only a web app, and sets no default flavor without platform folders", async () => {
		const tree = createStackTree();
		tree.write(".fallowrc.json", '{"ignorePatterns":[]}\n');
		await mobileAppGenerator(tree, { name: "phone", skipFlutter: true });
		await mobileAppGenerator(tree, { name: "site", platforms: "macos,web", skipFlutter: true });

		for (const file of ["Dockerfile", ".dockerignore", "cloud-run.config.sh", "web/flutter_bootstrap.js"]) {
			assert.ok(!tree.exists(`apps/phone/${file}`), file);
			assert.ok(tree.exists(`apps/site/${file}`), file);
		}
		assert.equal(readJson(tree, "apps/phone/project.json").targets["docker:build"], undefined);
		assert.equal(
			readJson(tree, "apps/site/project.json").targets["docker:build"].command,
			"node ../../scripts/flutter/prepare-web-deploy.mjs {projectName} && node ../../scripts/docker/build-docker-image.mjs {projectName}"
		);
		assert.ok(!tree.read("apps/phone/pubspec.yaml", "utf8").includes("default-flavor"));
	});

	it("adds a build target per platform and the opt-in targets", async () => {
		const tree = createStackTree();
		tree.write(".fallowrc.json", '{"ignorePatterns":[]}\n');
		await mobileAppGenerator(tree, {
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
	});

	it("adds the asset targets, the capture harness and the icon and splash YAML to every app", async () => {
		const tree = createStackTree();
		await mobileAppGenerator(tree, { name: "demo", platforms: "ios,web", skipFlutter: true });

		const { targets } = readJson(tree, "apps/demo/project.json");
		assert.equal(targets["generate-assets"].command, "node scripts/flutter/generate-assets.mjs {projectName} {args}");
		assert.equal(targets.capture.command, "pnpm nx run brand-assets:capture -- --app={projectName} {args}");
		assert.equal(targets["store-assets"].command, "pnpm nx run brand-assets:store -- --app={projectName} {args}");

		// The shared protocol holds no app code; the app part is the five functions the harness calls.
		const harness = tree.read("apps/demo/integration_test/capture_harness_test.dart", "utf8");
		assert.ok(harness.includes("CAPTURE_PLAN") && harness.includes("CAPTURE {") && harness.includes("error"));
		assert.ok(!harness.includes("package:demo/"));
		const app = tree.read("apps/demo/integration_test/capture_app.dart", "utf8");
		assert.ok(app.includes("package:demo/app.dart") && app.includes("captureActions"));
		for (const name of ["startApp", "isReady", "openRoute", "setTheme"]) {
			assert.ok(app.includes(`${name}(`), name);
		}
		assert.equal(tree.exists("apps/demo/integration_test/capture_test.dart"), false);
		assert.equal(tree.exists("apps/demo/integration_test/capture_actions.dart"), false);
		assert.ok(tree.read("apps/demo/test_driver/integration_test.dart", "utf8").includes("CAPTURE_DIR"));
		// The app's capture spec names its own project and one screen, so `brand-assets capture` runs with no edits.
		const spec = tree.read("apps/demo/capture.yaml", "utf8");
		assert.ok(spec.includes("app: demo") && spec.includes("driver: flutter") && spec.includes("open: /"));

		const icons = tree.read("apps/demo/flutter_launcher_icons.yaml", "utf8");
		assert.ok(icons.includes("ios: true") && icons.includes("android: false") && icons.includes("web:"));
		const splash = tree.read("apps/demo/flutter_native_splash.yaml", "utf8");
		assert.ok(splash.includes("web: true") && !splash.includes("android_12"));
		const pubspec = tree.read("apps/demo/pubspec.yaml", "utf8");
		assert.ok(pubspec.includes("flutter_launcher_icons:") && pubspec.includes("integration_test:"));
		assert.ok(pubspec.includes("family: Roboto") && pubspec.includes("family: NotoEmoji"));
		assert.ok(tree.read("apps/demo/web/flutter_bootstrap.js", "utf8").includes('fontFallbackBaseUrl: "assets/'));
	});

	it("tells Biome to leave the new app alone, and adds no web file to an app without the web", async () => {
		const tree = createStackTree();
		tree.write("biome.jsonc", '{\n\t"files": { "includes": [\n\t\t\t"!apps/*/ios",\n\t\t\t"!LOCAL_INFRA"\n\t] }\n}\n');
		await mobileAppGenerator(tree, { name: "demo", platforms: "android", skipFlutter: true });

		assert.ok(tree.read("biome.jsonc", "utf8").includes('"!apps/demo",'));
		assert.ok(!tree.exists("apps/demo/web/flutter_bootstrap.js"));
		assert.ok(!tree.read("apps/demo/pubspec.yaml", "utf8").includes("family: Roboto"));
	});

	it("leaves the opt-in targets out by default", async () => {
		const tree = createStackTree();
		await mobileAppGenerator(tree, { name: "demo", skipFlutter: true });

		const { targets } = readJson(tree, "apps/demo/project.json");
		assert.deepEqual(
			Object.keys(targets)
				.filter((name) => PLATFORM_TARGET.test(name))
				.sort(),
			["build-apk", "build-ios"]
		);
		assert.equal(targets["sync-api"], undefined);
		assert.equal(targets.codegen.command, "node scripts/flutter/codegen.mjs {projectName} {args}");
		assert.equal(targets["codegen-check"].command, "node scripts/flutter/codegen.mjs {projectName} --check");
	});

	it("lists the app's languages in an Info.plist flutter create wrote", () => {
		const folder = mkdtempSync(join(tmpdir(), "plist-"));
		const plist = join(folder, "Info.plist");
		writeFileSync(plist, '<plist version="1.0">\n<dict>\n</dict>\n</plist>\n');
		addPlistLocales(plist);
		addPlistLocales(join(folder, "missing.plist"));

		assert.ok(readFileSync(plist, "utf8").includes("<dict>\n\t<key>CFBundleLocalizations</key>"));
		rmSync(folder, { force: true, recursive: true });
	});

	it("rejects an unknown platform", async () => {
		const tree = createStackTree();
		await assert.rejects(mobileAppGenerator(tree, { name: "demo", platforms: "ios,linux", skipFlutter: true }), PLATFORM_ERROR);
	});

	it("returns a post-generation callback unless skipFlutter is set", async () => {
		const tree = createStackTree();
		// The generator only asks whether `flutter` runs, so a stand-in keeps this test independent of the SDK.
		const bin = mkdtempSync(join(tmpdir(), "fake-flutter-"));
		writeFileSync(join(bin, "flutter"), "#!/bin/sh\n", { mode: 0o755 });
		const { PATH } = process.env;
		process.env.PATH = `${bin}${delimiter}${PATH}`;
		try {
			assert.equal(typeof (await mobileAppGenerator(tree, { name: "demo" })), "function");
		} finally {
			process.env.PATH = PATH;
			rmSync(bin, { force: true, recursive: true });
		}
	});

	it("rejects invalid names and organizations", async () => {
		const tree = createStackTree();
		await assert.rejects(mobileAppGenerator(tree, { name: "Bad_Name", skipFlutter: true }), LOWERCASE_ERROR);
		await assert.rejects(mobileAppGenerator(tree, { name: "demo", orgId: "nodots", skipFlutter: true }), REVERSE_DOMAIN_ERROR);
	});

	it("rejects an app root that already exists", async () => {
		const tree = createStackTree();
		await mobileAppGenerator(tree, { name: "demo", skipFlutter: true });
		await assert.rejects(mobileAppGenerator(tree, { name: "demo", skipFlutter: true }), EXISTS_ERROR);
	});
});
