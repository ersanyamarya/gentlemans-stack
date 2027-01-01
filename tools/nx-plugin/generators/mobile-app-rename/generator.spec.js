const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createTreeWithEmptyWorkspace } = require("@nx/devkit/testing");
const { mobileAppGenerator } = require("../mobile-app/generator");
const { mobileAppRenameGenerator } = require("./generator");
const { seedStackWorkspace } = require("../shared/stack-workspace.test-helper");

const NOTHING_ERROR = /Nothing to rename/u;
const EXISTS_ERROR = /already exists/u;
const NOT_APP_ERROR = /not a Flutter app/u;
const REVERSE_DOMAIN_ERROR = /reverse-domain/u;
const RENAMED_CAPTURE_APP = /^app: task-board$/mu;

/** The platform files `flutter create` would add, reduced to the lines the rename touches. */
const createApp = async (name = "todo-mobile", orgId = "com.acme") => {
	const tree = createStackTree();
	tree.write(".fallowrc.json", '{"ignorePatterns":["keep"]}\n');
	await mobileAppGenerator(tree, { name, orgId, skipFlutter: true });
	const pkg = name.replace(/-/gu, "_");
	const camel = pkg.replace(/_(?<letter>\w)/gu, (_, c) => c.toUpperCase());
	const root = `apps/${name}`;
	tree.write(`${root}/android/app/build.gradle.kts`, `namespace = "${orgId}.${pkg}"\napplicationId = "${orgId}.${pkg}"\n`);
	tree.write(`${root}/android/app/src/main/AndroidManifest.xml`, `<application android:label="${pkg}" />\n`);
	tree.write(
		`${root}/android/app/src/main/kotlin/${orgId.replaceAll(".", "/")}/${pkg}/MainActivity.kt`,
		`package ${orgId}.${pkg}\n\nclass MainActivity\n`
	);
	tree.write(`${root}/ios/Runner/Info.plist`, `<key>CFBundleName</key>\n<string>${pkg}</string>\n`);
	tree.write(`${root}/ios/Runner.xcodeproj/project.pbxproj`, `PRODUCT_BUNDLE_IDENTIFIER = ${orgId}.${camel}.RunnerTests;\n`);
	return tree;
};

const createStackTree = () => seedStackWorkspace(createTreeWithEmptyWorkspace());

describe("mobileAppRenameGenerator", () => {
	it("renames the app that capture.yaml names", async () => {
		const tree = await createApp();
		await mobileAppRenameGenerator(tree, { name: "todo-mobile", newName: "task-board", skipFlutter: true });
		assert.match(tree.read("apps/task-board/capture.yaml", "utf8"), RENAMED_CAPTURE_APP);
	});

	it("renames the app everywhere", async () => {
		const tree = await createApp();
		await mobileAppRenameGenerator(tree, { name: "todo-mobile", newName: "task-board", skipFlutter: true });

		assert.ok(!tree.exists("apps/todo-mobile"));
		assert.deepEqual(JSON.parse(tree.read(".fallowrc.json", "utf8")).ignorePatterns, ["keep", "apps/task-board"]);
		const root = "apps/task-board";
		assert.equal(JSON.parse(tree.read(`${root}/project.json`, "utf8")).name, "task-board");
		assert.equal(JSON.parse(tree.read(`${root}/project.json`, "utf8")).sourceRoot, "apps/task-board/lib");
		assert.ok(tree.read(`${root}/pubspec.yaml`, "utf8").startsWith("name: task_board\n"));
		assert.ok(tree.read(`${root}/lib/main.dart`, "utf8").includes("TaskBoardApp"));
		assert.ok(tree.read(`${root}/lib/app.dart`, "utf8").includes("title: 'Task Board'"));
		assert.ok(tree.read(`${root}/test/support/test_app.dart`, "utf8").includes("package:task_board/app.dart"));
		assert.ok(tree.read(`${root}/README.md`, "utf8").includes("nx run task-board:analyze"));
		assert.ok(tree.read(`${root}/CLAUDE.md`, "utf8").includes("package `task_board`"));
		assert.ok(tree.read(`${root}/android/app/build.gradle.kts`, "utf8").includes('applicationId = "com.acme.task_board"'));
		assert.ok(tree.read(`${root}/android/app/src/main/AndroidManifest.xml`, "utf8").includes('android:label="task_board"'));
		assert.ok(tree.read(`${root}/ios/Runner/Info.plist`, "utf8").includes("<string>task_board</string>"));
		assert.ok(tree.read(`${root}/ios/Runner.xcodeproj/project.pbxproj`, "utf8").includes("com.acme.taskBoard.RunnerTests"));
		const activity = `${root}/android/app/src/main/kotlin/com/acme/task_board/MainActivity.kt`;
		assert.ok(tree.read(activity, "utf8").startsWith("package com.acme.task_board\n"));
		assert.ok(!tree.exists("apps/task-board/android/app/src/main/kotlin/com/acme/todo_mobile"));
	});

	it("renames the Mac app's product, which Xcode keeps apart from the bundle id", async () => {
		const tree = await createApp();
		const old = "apps/todo-mobile/macos";
		tree.write(`${old}/Runner/Configs/AppInfo.xcconfig`, "PRODUCT_NAME = todo_mobile\n");
		tree.write(
			`${old}/Runner.xcodeproj/project.pbxproj`,
			'PRODUCT_NAME = todo_mobile_dev;\nTEST_HOST = "$(BUILT_PRODUCTS_DIR)/todo_mobile_dev.app/$(BUNDLE_EXECUTABLE_FOLDER_PATH)/todo_mobile_dev";\n'
		);
		tree.write(`${old}/Runner.xcodeproj/xcshareddata/xcschemes/Runner.xcscheme`, 'BuildableName = "todo_mobile.app"\n');
		await mobileAppRenameGenerator(tree, { name: "todo-mobile", newName: "task-board", skipFlutter: true });

		const read = (file) => tree.read(`apps/task-board/macos/${file}`, "utf8");
		assert.equal(read("Runner/Configs/AppInfo.xcconfig"), "PRODUCT_NAME = task_board\n");
		assert.equal(
			read("Runner.xcodeproj/project.pbxproj"),
			'PRODUCT_NAME = task_board_dev;\nTEST_HOST = "$(BUILT_PRODUCTS_DIR)/task_board_dev.app/$(BUNDLE_EXECUTABLE_FOLDER_PATH)/task_board_dev";\n'
		);
		assert.equal(read("Runner.xcodeproj/xcshareddata/xcschemes/Runner.xcscheme"), 'BuildableName = "task_board.app"\n');
	});

	it("changes only the organization", async () => {
		const tree = await createApp();
		await mobileAppRenameGenerator(tree, { name: "todo-mobile", orgId: "io.newco", skipFlutter: true });

		const root = "apps/todo-mobile";
		assert.ok(tree.read(`${root}/android/app/build.gradle.kts`, "utf8").includes('namespace = "io.newco.todo_mobile"'));
		assert.ok(tree.read(`${root}/ios/Runner.xcodeproj/project.pbxproj`, "utf8").includes("io.newco.todoMobile.RunnerTests"));
		assert.ok(tree.read(`${root}/CLAUDE.md`, "utf8").includes("io.newco"));
		assert.ok(tree.exists(`${root}/android/app/src/main/kotlin/io/newco/todo_mobile/MainActivity.kt`));
		assert.ok(!tree.exists(`${root}/android/app/src/main/kotlin/com`));
	});

	it("replaces an app id its owner chose, so a renamed copy never keeps it", async () => {
		const tree = await createApp();
		const old = "apps/todo-mobile";
		tree.write(`${old}/android/app/build.gradle.kts`, 'namespace = "com.acme.todo_mobile"\napplicationId = "com.acme.chosen"\n');
		tree.write(`${old}/ios/Runner.xcodeproj/project.pbxproj`, "PRODUCT_BUNDLE_IDENTIFIER = com.acme.chosen.RunnerTests;\n");
		tree.write(`${old}/macos/Runner/Configs/AppInfo.xcconfig`, "PRODUCT_BUNDLE_IDENTIFIER = com.acme.chosen\n");
		await mobileAppRenameGenerator(tree, { name: "todo-mobile", newName: "task-board", orgId: "io.newco", skipFlutter: true });

		const read = (file) => tree.read(`apps/task-board/${file}`, "utf8");
		assert.equal(
			read("android/app/build.gradle.kts"),
			'namespace = "io.newco.task_board"\napplicationId = "io.newco.task_board"\n'
		);
		assert.equal(read("ios/Runner.xcodeproj/project.pbxproj"), "PRODUCT_BUNDLE_IDENTIFIER = io.newco.taskBoard.RunnerTests;\n");
		assert.equal(read("macos/Runner/Configs/AppInfo.xcconfig"), "PRODUCT_BUNDLE_IDENTIFIER = io.newco.taskBoard\n");
	});

	it("keeps a chosen app id's last part when only the organization changes", async () => {
		const tree = await createApp();
		const gradle = "apps/todo-mobile/android/app/build.gradle.kts";
		tree.write(gradle, 'namespace = "com.acme.todo_mobile"\napplicationId = "com.acme.chosen"\n');
		await mobileAppRenameGenerator(tree, { name: "todo-mobile", orgId: "io.newco", skipFlutter: true });

		assert.equal(tree.read(gradle, "utf8"), 'namespace = "io.newco.todo_mobile"\napplicationId = "io.newco.chosen"\n');
	});

	it("changes only the display name", async () => {
		const tree = await createApp();
		await mobileAppRenameGenerator(tree, { appName: "Tasks", name: "todo-mobile", skipFlutter: true });

		assert.ok(tree.read("apps/todo-mobile/lib/app.dart", "utf8").includes("title: 'Tasks'"));
		assert.ok(tree.read("apps/todo-mobile/pubspec.yaml", "utf8").startsWith("name: todo_mobile\n"));
	});

	it("does not corrupt short names that appear inside other words", async () => {
		const tree = await createApp("app");
		await mobileAppRenameGenerator(tree, { name: "app", newName: "shop", skipFlutter: true });

		assert.ok(tree.exists("apps/shop/lib/app.dart"));
		assert.ok(tree.read("apps/shop/lib/main.dart", "utf8").includes("import 'package:shop/app.dart';"));
	});

	it("keeps package imports sorted when the new name sorts somewhere else", async () => {
		const tree = await createApp("zed");
		await mobileAppRenameGenerator(tree, { name: "zed", newName: "aaa", skipFlutter: true });

		const main = tree.read("apps/aaa/lib/main.dart", "utf8");
		assert.ok(main.indexOf("package:aaa/app.dart") < main.indexOf("package:flutter/material.dart"));
	});

	it("rejects bad input", async () => {
		const tree = await createApp();
		await createApp("other").then((other) => other.write("apps/taken/pubspec.yaml", "name: taken\n"));
		await assert.rejects(mobileAppRenameGenerator(tree, { name: "todo-mobile", skipFlutter: true }), NOTHING_ERROR);
		await assert.rejects(mobileAppRenameGenerator(tree, { name: "missing", newName: "x", skipFlutter: true }), NOT_APP_ERROR);
		await assert.rejects(
			mobileAppRenameGenerator(tree, { name: "todo-mobile", orgId: "bad", skipFlutter: true }),
			REVERSE_DOMAIN_ERROR
		);
		tree.write("apps/taken/pubspec.yaml", "name: taken\n");
		await assert.rejects(
			mobileAppRenameGenerator(tree, { name: "todo-mobile", newName: "taken", skipFlutter: true }),
			EXISTS_ERROR
		);
	});
});
