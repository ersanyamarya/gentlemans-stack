// The generator and apps/todo-mobile are the same base. This fails when one changes without the other. It stays in the
// stack: `init-project` takes tools/nx-plugin out of a project, which installs it from npm.
const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const { join, relative } = require("node:path");
const { before, describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { mobileAppGenerator } = require("./generator");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");

// biome-ignore lint/correctness/noGlobalDirnameFilename: CommonJS, where import.meta is a syntax error
const FILES = join(__dirname, "files");
// biome-ignore lint/correctness/noGlobalDirnameFilename: CommonJS, where import.meta is a syntax error
const APP = join(__dirname, "../../../../apps/todo-mobile");

/** Written by the generator byte for byte as they are in todo-mobile. */
const SHARED = [
	"analysis_options.yaml",
	"build.yaml",
	"integration_test/capture_harness_test.dart",
	"lib/core/layouts/app_shell.dart",
	"lib/core/layouts/page_frame.dart",
	"lib/core/layouts/sidebar_nav.dart",
	"lib/core/localization/app_localization.dart",
	"lib/core/localization/user_message.dart",
	"lib/core/logging/app_logger.dart",
	"lib/core/sync/local_store.dart",
	"lib/core/sync/record_type.dart",
	"lib/core/sync/retry_policy.dart",
	"lib/core/sync/start_sync.dart",
	"lib/core/sync/sync_controller.dart",
	"lib/core/sync/sync_providers.dart",
	"lib/core/sync/sync_repository.dart",
	"lib/core/sync/sync_state.dart",
	"lib/core/theme/app_shapes.dart",
	"lib/core/theme/app_theme.dart",
	"lib/core/theme/app_typography.dart",
	"lib/features/design_tokens/design_tokens_screen.dart",
	"lib/features/settings/language_settings.dart",
	"lib/widgets/centered_content.dart",
	"lib/widgets/paged_list_controller.dart",
	"test/flutter_test_config.dart",
	"test/logging_test.dart",
	"test/sync/fake_services.dart",
	"test/sync/local_store_test.dart",
	"test/sync/retry_policy_test.dart",
	"test/sync/sync_controller_test.dart",
	"test/sync/sync_repository_test.dart",
	"test/sync/test_records.dart",
	"test/theme_test.dart",
	"test/translations_test.dart",
	"test_driver/integration_test.dart",
	"web/flutter_bootstrap.js",
];

/** A new app's own shape: it has no sign-in, API or todo code, or the file is filled in from the app's name and tokens. */
const OWN = [
	"CLAUDE.md",
	"README.md",
	"assets/translations/de.json",
	"assets/translations/en.json",
	"capture.yaml",
	"flutter_launcher_icons.yaml",
	"flutter_native_splash.yaml",
	"integration_test/capture_app.dart",
	"lib/app.dart",
	"lib/core/auth/sync_session.dart",
	"lib/core/layouts/app_destination.dart",
	"lib/core/router/app_router.dart",
	"lib/core/router/app_routes.dart",
	"lib/features/home/home_screen.dart",
	"lib/features/settings/settings_screen.dart",
	"lib/main.dart",
	"project.json",
	"pubspec.yaml",
	"swagger_parser.yaml",
	"test/layout_shell_test.dart",
	"test/localization_test.dart",
	"test/support/test_app.dart",
	"test/widget_test.dart",
];

const DEPENDENCY = /^ {2}(?<name>[a-z_0-9]+):(?<version>.*)$/gmu;
const GENERATION = /^ +generation:\n(?<settings>(?: +(?:http_client|serializer|prune_unused_models): .*\n)+)/mu;

const TEMPLATE_SUFFIX = /\.template$/u;
const readApp = (file) => readFileSync(join(APP, file), "utf8");
const dependencies = (pubspec) =>
	Object.fromEntries(
		[...pubspec.slice(pubspec.indexOf("\ndependencies:\n"), pubspec.indexOf("\nflutter:\n")).matchAll(DEPENDENCY)].map((match) => [
			match.groups.name,
			match.groups.version,
		])
	);
const settings = (yaml) =>
	yaml
		.match(GENERATION)
		.groups.settings.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
const entries = (value, prefix = "") =>
	Object.entries(value).flatMap(([key, child]) =>
		typeof child === "string" ? [[prefix + key, child]] : entries(child, `${prefix}${key}.`)
	);

describe("the app the mobile-app generator writes and apps/todo-mobile", () => {
	const tree = seedStackWorkspace(createTreeWithEmptyWorkspace());
	const generated = (file) => tree.read(`apps/todo-mobile/${file}`, "utf8");

	before(async () => {
		await mobileAppGenerator(tree, { name: "todo-mobile", platforms: "android,ios,macos,web", skipFlutter: true });
	});

	it("knows every template as shared or the generator's own", () => {
		const templates = readdirSync(FILES, { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => relative(FILES, join(entry.parentPath, entry.name)).replace(TEMPLATE_SUFFIX, ""));

		assert.deepEqual(templates.sort(), [...SHARED, ...OWN].sort());
	});

	for (const file of SHARED) {
		it(`writes ${file} as todo-mobile has it`, () => {
			assert.equal(generated(file), readApp(file));
		});
	}

	it("uses the packages, at the versions, that todo-mobile uses", () => {
		const app = dependencies(readApp("pubspec.yaml"));
		for (const [name, version] of Object.entries(dependencies(generated("pubspec.yaml")))) {
			assert.equal(app[name], version, name);
		}
	});

	it("has todo-mobile's codegen targets and client settings", () => {
		const app = JSON.parse(readApp("project.json")).targets;
		const { targets } = JSON.parse(generated("project.json"));
		for (const name of ["codegen", "codegen-check"]) {
			assert.deepEqual(targets[name].dependsOn, app[name].dependsOn, name);
			assert.equal(targets[name].command.replace("{projectName}", "todo-mobile"), app[name].command, name);
		}
		assert.deepEqual(settings(generated("swagger_parser.yaml")), settings(readApp("swagger_parser.yaml")));
	});

	it("has todo-mobile's text for every translation they share", () => {
		for (const language of ["de", "en"]) {
			const file = `assets/translations/${language}.json`;
			const app = Object.fromEntries(entries(JSON.parse(readApp(file))));
			// The home page is the one screen a new app has and todo-mobile does not.
			const shared = entries(JSON.parse(generated(file))).filter(([key]) => !key.startsWith("home."));
			assert.deepEqual(
				shared,
				shared.map(([key]) => [key, app[key]]),
				language
			);
		}
	});
});
