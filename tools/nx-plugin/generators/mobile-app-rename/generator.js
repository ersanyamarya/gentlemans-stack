const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { formatFiles, joinPathFragments, names, visitNotIgnoredFiles, workspaceRoot } = require("@nx/devkit");
const { assertDesignTokens, runTokenGenerator } = require("../shared/design-tokens");
const { ORG_ID_PATTERN, PROJECT_NAME_PATTERN, toTitle, updateFallowIgnore } = require("../shared/generator-utils");

const textFilePattern =
	/\.(?:dart|yaml|json|md|kt|kts|xml|plist|pbxproj|gradle|swift|xcconfig|properties|storyboard|xcscheme|entitlements)$/u;
const applicationIdPattern = /applicationId = "(?<name>[^"]+)"/u;
const namespacePattern = /namespace = "(?<name>[^"]+)"/u;
const pubspecNamePattern = /^name: (?<id>\S+)/mu;

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
/** Matches `value` only when it is not part of a longer identifier or kebab/snake name. */
const standalone = (value) => new RegExp(`(?<![\\w.-])${escapeRegExp(value)}(?![\\w-])`, "gu");

const readApp = (tree, projectRoot) => {
	const pubspec = tree.read(joinPathFragments(projectRoot, "pubspec.yaml"), "utf8");
	const gradle = tree.read(joinPathFragments(projectRoot, "android/app/build.gradle.kts"), "utf8");
	const packageName = pubspec?.match(pubspecNamePattern)?.[1];
	const applicationId = gradle?.match(applicationIdPattern)?.[1];
	// The namespace always ends in the package name. The applicationId may be one the owner chose for the stores.
	const namespace = gradle?.match(namespacePattern)?.[1] ?? applicationId;
	if (!(packageName && applicationId && namespace.endsWith(`.${packageName}`))) {
		throw new Error(`${projectRoot} is not a mobile app made by mobile-app (pubspec name or android applicationId not found).`);
	}
	const orgId = namespace.slice(0, -packageName.length - 1);
	return { chosenId: applicationId === namespace ? undefined : applicationId, orgId, packageName };
};

const moveDirectory = (tree, from, to) => {
	visitNotIgnoredFiles(tree, from, (file) => {
		tree.write(joinPathFragments(to, path.posix.relative(from, file)), tree.read(file));
	});
	tree.delete(from);
};

/** Ordered rewrites: the organization first, then everything that depends on the package or app name. */
const createRewrites = (before, after) => {
	const rewrites = [];
	if (before.chosenId && before.packageName !== after.packageName) {
		// A new app gets the ids `mobile-app` gives: the package name on Android, camelCase on iOS and macOS.
		rewrites.push(
			[
				new RegExp(`(applicationId = ")${escapeRegExp(before.chosenId)}(?=")`, "gu"),
				(_, start) => `${start}${after.orgId}.${after.packageName}`,
			],
			[standalone(before.chosenId), `${after.orgId}.${names(after.packageName).propertyName}`]
		);
	}
	if (before.orgId !== after.orgId) {
		rewrites.push([standalone(before.orgId), after.orgId]);
	}
	if (before.packageName !== after.packageName) {
		const oldCamel = names(before.packageName).propertyName;
		const newCamel = names(after.packageName).propertyName;
		rewrites.push(
			[new RegExp(`(${escapeRegExp(after.orgId)}\\.)${escapeRegExp(before.packageName)}(?![\\w])`, "gu"), `$1${after.packageName}`],
			[new RegExp(`(${escapeRegExp(after.orgId)}\\.)${escapeRegExp(oldCamel)}(?![\\w])`, "gu"), `$1${newCamel}`],
			[new RegExp(`package:${escapeRegExp(before.packageName)}/`, "gu"), `package:${after.packageName}/`],
			[new RegExp(`^name: ${escapeRegExp(before.packageName)}$`, "mu"), `name: ${after.packageName}`],
			[new RegExp(`(?<=package \`)${escapeRegExp(before.packageName)}(?=\`)`, "gu"), after.packageName],
			[new RegExp(`android:label="${escapeRegExp(before.packageName)}"`, "gu"), `android:label="${after.packageName}"`],
			[
				new RegExp(`(<key>CFBundleName</key>\\s*<string>)${escapeRegExp(before.packageName)}(</string>)`, "gu"),
				`$1${after.packageName}$2`,
			]
		);
		// The Mac product name, which Xcode repeats in the test host and the schemes, with `_dev` for the development flavor.
		const old = escapeRegExp(before.packageName);
		rewrites.push(
			[new RegExp(`(?<=PRODUCT_NAME = )${old}(?=(?:_dev)?;?$)`, "gmu"), after.packageName],
			[new RegExp(`(?<![\\w.-])${old}(?=(?:_dev)?\\.app(?![\\w]))`, "gu"), after.packageName],
			[new RegExp(`(?<=\\(BUNDLE_EXECUTABLE_FOLDER_PATH\\)/)${old}(?=(?:_dev)?")`, "gu"), after.packageName]
		);
	}
	if (before.fileName !== after.fileName) {
		rewrites.push(
			[standalone(before.className), after.className],
			// Only the places the generator writes the project name: paths, project.json, `nx run <name>:` and "Nx project `<name>`".
			[new RegExp(`(?<=apps/)${escapeRegExp(before.fileName)}(?![\\w-])`, "gu"), after.fileName],
			[new RegExp(`(?<=^app: )${escapeRegExp(before.fileName)}$`, "mu"), after.fileName],
			[new RegExp(`(?<="name": ")${escapeRegExp(before.fileName)}(?=")`, "gu"), after.fileName],
			[new RegExp(`(?<=nx run )${escapeRegExp(before.fileName)}(?=:)`, "gu"), after.fileName],
			[new RegExp(`(?<=Nx project \`)${escapeRegExp(before.fileName)}(?=\`)`, "gu"), after.fileName]
		);
	}
	if (before.title !== after.title) {
		rewrites.push([new RegExp(escapeRegExp(before.title), "gu"), after.title]);
	}
	return rewrites;
};

const runFlutterRefresh = (projectRoot) => {
	runTokenGenerator(workspaceRoot);
	execFileSync("flutter", ["pub", "get"], { cwd: path.join(workspaceRoot, projectRoot), stdio: "inherit" });
};

const assertValidOptions = (options, newFileName) => {
	for (const [label, value] of [
		["name", options.name],
		["newName", newFileName],
	]) {
		if (!PROJECT_NAME_PATTERN.test(value ?? "")) {
			throw new Error(`${label} must use lowercase letters, numbers, and hyphens, and start with a letter.`);
		}
	}
	if (options.orgId !== undefined && !ORG_ID_PATTERN.test(options.orgId)) {
		throw new Error("orgId must be a reverse-domain name such as com.example.");
	}
};

const describeNames = ({ fileName, orgId, packageName, title }) => ({
	className: `${names(fileName).className}App`,
	fileName,
	orgId,
	packageName,
	title,
});

// Lint wants package imports in alphabetical order, and a new package name can sort somewhere else.
const PACKAGE_IMPORTS = /(?:^import 'package:[^\n]*\n(?:\n(?=import 'package:))?)+/gmu;
const sortPackageImports = (source) =>
	source.replace(PACKAGE_IMPORTS, (block) => `${block.split("\n").filter(Boolean).sort().join("\n")}\n`);

const applyRewrites = (tree, root, rewrites) => {
	visitNotIgnoredFiles(tree, root, (file) => {
		if (!textFilePattern.test(file)) {
			return;
		}
		const content = tree.read(file, "utf8");
		const renamed = rewrites.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), content);
		if (renamed !== content) {
			tree.write(file, file.endsWith(".dart") ? sortPackageImports(renamed) : renamed);
		}
	});
};

/** Kotlin sources live in a folder per package segment, so MainActivity moves when the org or the package changes. */
const moveMainActivity = (tree, root, before, after) => {
	const kotlinRoot = joinPathFragments(root, "android/app/src/main/kotlin");
	const oldActivity = joinPathFragments(kotlinRoot, ...before.orgId.split("."), before.packageName, "MainActivity.kt");
	if (!tree.exists(oldActivity) || (before.orgId === after.orgId && before.packageName === after.packageName)) {
		return;
	}
	const source = tree.read(oldActivity);
	tree.delete(kotlinRoot);
	tree.write(joinPathFragments(kotlinRoot, ...after.orgId.split("."), after.packageName, "MainActivity.kt"), source);
};

async function mobileAppRenameGenerator(tree, options) {
	const oldFileName = options.name;
	const newFileName = options.newName ?? oldFileName;
	assertValidOptions(options, newFileName);

	const oldRoot = joinPathFragments("apps", oldFileName);
	if (!tree.exists(joinPathFragments(oldRoot, "pubspec.yaml"))) {
		throw new Error(`${oldRoot} is not a Flutter app (no pubspec.yaml).`);
	}
	const newRoot = joinPathFragments("apps", newFileName);
	if (newFileName !== oldFileName && tree.exists(newRoot)) {
		throw new Error(`${newRoot} already exists.`);
	}

	if (!options.skipFlutter) {
		// The token generator runs afterwards, so stop now if it cannot.
		assertDesignTokens(tree);
	}
	const current = readApp(tree, oldRoot);
	const before = {
		...describeNames({ ...current, fileName: oldFileName, title: toTitle(oldFileName) }),
		chosenId: current.chosenId,
	};
	const after = describeNames({
		fileName: newFileName,
		orgId: options.orgId ?? before.orgId,
		packageName: newFileName.replace(/-/gu, "_"),
		title: options.appName ?? (newFileName === oldFileName ? before.title : toTitle(newFileName)),
	});
	if (JSON.stringify({ ...before, chosenId: undefined }) === JSON.stringify(after)) {
		throw new Error("Nothing to rename: pass newName, orgId or appName.");
	}

	applyRewrites(tree, oldRoot, createRewrites(before, after));
	moveMainActivity(tree, oldRoot, before, after);
	if (newRoot !== oldRoot) {
		moveDirectory(tree, oldRoot, newRoot);
		updateFallowIgnore(tree, { add: newRoot, remove: oldRoot });
	}
	await formatFiles(tree);

	if (!options.skipFlutter) {
		return () => runFlutterRefresh(newRoot);
	}
}

module.exports = { mobileAppRenameGenerator };
