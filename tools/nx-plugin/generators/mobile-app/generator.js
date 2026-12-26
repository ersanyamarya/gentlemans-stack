const { execFileSync } = require("node:child_process");
const { existsSync, rmSync } = require("node:fs");
const path = require("node:path");
const { formatFiles, generateFiles, joinPathFragments, names, updateJson, workspaceRoot } = require("@nx/devkit");
const {
	assertProjectRootAvailable,
	ORG_ID_PATTERN,
	PROJECT_NAME_PATTERN,
	toTitle,
	updateFallowIgnore,
} = require("../shared/generator-utils");

const DEFAULT_ORG_ID = "com.gentlemansstack";
const FALLBACK_DART_SDK = "3.9.0";
const dartVersionPattern = /Dart SDK version: (?<version>\d+\.\d+\.\d+)/u;
/** Each platform's build target and the `flutter build` subcommand behind it. */
const PLATFORM_BUILDS = {
	android: { build: "apk", target: "build-apk" },
	ios: { build: "ios", target: "build-ios" },
	macos: { build: "macos", target: "build-macos" },
	web: { build: "web", target: "build-web" },
};
const DEFAULT_PLATFORMS = "ios,android";
const FLUTTER_TARGET_DEPENDS_ON = ["pub-get", "design-tokens:generate"];

/** Platform folders to create, from `--platforms=ios,android,web,macos`. */
const parsePlatforms = (value = DEFAULT_PLATFORMS) => {
	const platforms = [...new Set(value.split(",").map((platform) => platform.trim()))];
	if (platforms.some((platform) => !PLATFORM_BUILDS[platform])) {
		throw new Error(`platforms must be a comma-separated list of ${Object.keys(PLATFORM_BUILDS).join(", ")}.`);
	}
	return platforms;
};

/** The installed Dart SDK sets the pubspec lower bound, so the app always resolves with the toolchain that created it. */
const detectDartSdk = () => {
	try {
		return (
			execFileSync("dart", ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).match(dartVersionPattern)?.[1] ??
			FALLBACK_DART_SDK
		);
	} catch {
		return FALLBACK_DART_SDK;
	}
};

const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: "inherit" });

/**
 * Adds the opt-in targets to the template's project.json (see docs/flutter-targets.md): one build per platform, plus
 * `sync-api` and `codegen` when asked for. `generate-assets`, `capture` and `store-assets` are in every app.
 */
const addOptionalTargets = (tree, projectRoot, { codegen, platforms, syncApi }) => {
	updateJson(tree, joinPathFragments(projectRoot, "project.json"), (project) => {
		const targets = { ...project.targets };
		for (const platform of platforms) {
			const { build, target } = PLATFORM_BUILDS[platform];
			targets[target] = {
				command: `flutter build ${build}`,
				dependsOn: FLUTTER_TARGET_DEPENDS_ON,
				options: { cwd: "{projectRoot}" },
			};
		}
		if (syncApi) {
			targets["sync-api"] = {
				command: "node scripts/flutter/sync-api-schema.mjs {projectName} {args}",
				options: { cwd: "{workspaceRoot}" },
			};
		}
		if (codegen) {
			targets.codegen = {
				command: "node scripts/flutter/codegen.mjs {projectName} {args}",
				dependsOn: ["pub-get"],
				options: { cwd: "{workspaceRoot}" },
			};
		}
		return { ...project, targets };
	});
};

/**
 * Runs `flutter create --org <orgId> --project-name <packageName> apps/<name>` from the workspace root. The platform folders
 * come from it; it never overwrites the files this generator already wrote.
 */
const setUpFlutter = ({ orgId, packageName, platforms, projectRoot }) => {
	try {
		run(
			"flutter",
			["create", "--org", orgId, "--project-name", packageName, "--platforms", platforms.join(","), "--no-pub", projectRoot],
			workspaceRoot
		);
	} catch (error) {
		throw new Error("flutter create failed. Install the Flutter SDK or re-run with --skipFlutter.", { cause: error });
	}
	const cwd = path.join(workspaceRoot, projectRoot);
	// flutter create drops an IDE file we do not want in the repo.
	const imlFile = path.join(cwd, `${packageName}.iml`);
	if (existsSync(imlFile)) {
		rmSync(imlFile);
	}
	run("node", [path.join(workspaceRoot, "ui-libs/design-tokens/scripts/generate.mjs")], workspaceRoot);
	run("flutter", ["pub", "get"], cwd);
};

/** Biome leaves a Flutter app alone: what it would lint there is written by Flutter and its plugins. */
const ignoreInBiome = (tree, projectRoot) => {
	const text = tree.read("biome.jsonc", "utf8");
	const anchor = '"!apps/*/ios",\n';
	if (text?.includes(anchor)) {
		tree.write("biome.jsonc", text.replace(anchor, `${anchor}\t\t\t"!${projectRoot}",\n`));
	}
};

async function mobileAppGenerator(tree, options) {
	if (!PROJECT_NAME_PATTERN.test(options.name ?? "")) {
		throw new Error("name must use lowercase letters, numbers, and hyphens, and start with a letter.");
	}
	const orgId = options.orgId ?? DEFAULT_ORG_ID;
	if (!ORG_ID_PATTERN.test(orgId)) {
		throw new Error("orgId must be a reverse-domain name such as com.example.");
	}
	const platforms = parsePlatforms(options.platforms);

	const { className, fileName } = names(options.name);
	const projectRoot = joinPathFragments("apps", fileName);
	assertProjectRootAvailable(tree, projectRoot);

	const packageName = fileName.replace(/-/gu, "_");
	// biome-ignore lint/correctness/noGlobalDirnameFilename: this generator is CommonJS, where import.meta is a syntax error
	generateFiles(tree, path.join(__dirname, "files"), projectRoot, {
		className: `${className}App`,
		dartSdk: detectDartSdk(),
		// Which platforms the icon and splash YAML templates configure.
		hasAndroid: platforms.includes("android"),
		hasIos: platforms.includes("ios"),
		hasMacos: platforms.includes("macos"),
		hasWeb: platforms.includes("web"),
		orgId,
		packageName,
		projectName: fileName,
		projectRoot,
		// Lint wants imports in alphabetical order, and where the app's own package falls depends on its name.
		sortImports: (...statements) => statements.sort().join("\n"),
		title: toTitle(fileName),
	});

	if (!platforms.includes("web")) {
		tree.delete(joinPathFragments(projectRoot, "web/flutter_bootstrap.js"));
	}
	ignoreInBiome(tree, projectRoot);

	addOptionalTargets(tree, projectRoot, {
		codegen: options.codegen ?? false,
		platforms,
		syncApi: options.syncApi ?? false,
	});
	updateFallowIgnore(tree, { add: projectRoot });
	await formatFiles(tree);

	if (options.skipFlutter) {
		return;
	}
	return () => setUpFlutter({ orgId, packageName, platforms, projectRoot });
}

module.exports = { mobileAppGenerator };
