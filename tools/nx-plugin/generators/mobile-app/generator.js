const { execFileSync } = require("node:child_process");
const { existsSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const {
	formatFiles,
	generateFiles,
	installPackagesTask,
	joinPathFragments,
	names,
	updateJson,
	workspaceRoot,
} = require("@nx/devkit");
const { isStackWorkspace, scriptCommand } = require("../shared/app-utils");
const { ensureDesignTokens, readDesignTokens, runTokenGenerator } = require("../shared/design-tokens");
const {
	addRootDevDependencies,
	assertProjectRootAvailable,
	ORG_ID_PATTERN,
	PROJECT_NAME_PATTERN,
	readTreeJson,
	toTitle,
	updateFallowIgnore,
} = require("../shared/generator-utils");
const { setUpNative } = require("./native-setup");

const CONFIG_FILE = "gentlemans-stack.config.json";
const BRAND_ASSETS = "tools/brand-assets/package.json";
const FALLBACK_DART_SDK = "3.13.0";
const dartVersionPattern = /Dart SDK version: (?<version>\d+\.\d+\.\d+)/u;
/** Each platform's build target and the `flutter build` subcommand behind it. */
const PLATFORM_BUILDS = {
	android: { build: "apk", target: "build-apk" },
	ios: { build: "ios", target: "build-ios" },
	macos: { build: "macos", target: "build-macos" },
	web: { build: "web", target: "build-web" },
};
const DEFAULT_PLATFORMS = "ios,android";
/** The languages of assets/translations, which iOS and macOS only offer when Info.plist lists them. */
const PLIST_LOCALES =
	"\t<key>CFBundleLocalizations</key>\n\t<array>\n\t\t<string>de</string>\n\t\t<string>en</string>\n\t</array>\n";
const FLUTTER_TARGET_DEPENDS_ON = ["pub-get", "design-tokens:generate"];
/** The platforms a `development` and a `production` app can be installed side by side on. */
const NATIVE_PLATFORMS = ["android", "ios", "macos"];
/** Only a web build is served, so only an app with the web platform has these. */
const WEB_DEPLOY_FILES = ["Dockerfile", "cloud-run.config.sh", "web/flutter_bootstrap.js"];

/** A Flutter script of the workspace, or the same one from `@gentlemans-stack/scripts`. */
const flutterScript = (tree, name) => scriptCommand(tree, { command: `flutter-${name}`, file: `scripts/flutter/${name}.mjs` });

/** The stack runs brand-assets from source; a project installs it and runs its bin. */
const brandAssetsCommand = (tree, command) =>
	tree.exists(BRAND_ASSETS) ? `pnpm nx run brand-assets:${command} --` : `brand-assets ${command}`;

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
 * Adds the opt-in targets to the template's project.json (see docs/flutter-targets.md): one build per platform,
 * `docker:build` for the web, plus `sync-api` when asked for. `codegen`, `generate-assets`, `capture` and `store-assets` are in every app.
 */
const addOptionalTargets = (tree, projectRoot, { platforms, syncApi }) => {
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
		if (platforms.includes("web")) {
			const deploy = scriptCommand(tree, {
				command: "flutter-prepare-web-deploy",
				file: "scripts/flutter/prepare-web-deploy.mjs",
				prefix: "../../",
			});
			const image = scriptCommand(tree, {
				command: "docker-build",
				file: "scripts/docker/build-docker-image.mjs",
				prefix: "../../",
			});
			targets["docker:build"] = {
				cache: false,
				command: `${deploy} {projectName} && ${image} {projectName}`,
				dependsOn: FLUTTER_TARGET_DEPENDS_ON,
				options: { cwd: "{projectRoot}" },
			};
		}
		if (syncApi) {
			targets["sync-api"] = {
				command: `${flutterScript(tree, "sync-api-schema")} {projectName} {args}`,
				options: { cwd: "{workspaceRoot}" },
			};
		}
		return { ...project, targets };
	});
};

/** Lists the app's languages in the `Info.plist` that `flutter create` wrote for an Apple platform. */
const addPlistLocales = (plist) => {
	if (existsSync(plist)) {
		writeFileSync(plist, readFileSync(plist, "utf8").replace("<dict>\n", `<dict>\n${PLIST_LOCALES}`));
	}
};

/**
 * Runs `flutter create --org <orgId> --project-name <packageName> apps/<name>` from the workspace root. The platform folders
 * come from it; it never overwrites the files this generator already wrote.
 */
const setUpFlutter = async ({ orgId, packageName, platforms, projectRoot, title, tree }) => {
	// The token generator may have just been added to package.json.
	await installPackagesTask(tree);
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
	for (const platform of ["ios", "macos"]) {
		addPlistLocales(path.join(cwd, platform, "Runner/Info.plist"));
	}
	setUpNative(cwd, { packageName, platforms, title });
	runTokenGenerator(workspaceRoot);
	run("flutter", ["pub", "get"], cwd);
	// Where a line wraps depends on the app's name, and `format-check` fails on a difference.
	run("dart", ["format", "lib", "test", "integration_test", "tool"], cwd);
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
	const orgId = options.orgId ?? readTreeJson(tree, CONFIG_FILE).orgId;
	if (!orgId) {
		throw new Error(`No organization ID: pass --orgId=com.example, or set "orgId" in ${CONFIG_FILE}.`);
	}
	if (!ORG_ID_PATTERN.test(orgId)) {
		throw new Error("orgId must be a reverse-domain name such as com.example.");
	}
	const platforms = parsePlatforms(options.platforms);

	const { className, fileName } = names(options.name);
	const projectRoot = joinPathFragments("apps", fileName);
	assertProjectRootAvailable(tree, projectRoot);
	if (!options.skipFlutter) {
		try {
			execFileSync("flutter", ["--version"], { stdio: "ignore" });
		} catch (error) {
			throw new Error("The Flutter SDK is not on PATH. Install it or pass --skipFlutter.", { cause: error });
		}
	}
	// Stops here, before anything is written, when the project's tokens cannot be generated from.
	ensureDesignTokens(tree);
	// The pubspec declares what the token generator copies.
	const { font: fonts } = readDesignTokens(tree);

	const packageName = fileName.replace(/-/gu, "_");
	const title = toTitle(fileName);
	// biome-ignore lint/correctness/noGlobalDirnameFilename: this generator is CommonJS, where import.meta is a syntax error
	generateFiles(tree, path.join(__dirname, "files"), projectRoot, {
		brandAssets: (command) => brandAssetsCommand(tree, command),
		className: `${className}App`,
		dartSdk: detectDartSdk(),
		fonts,
		// Without `flutter create` there are no native flavors, and a default flavor would fail every build.
		flavored: !options.skipFlutter && platforms.some((platform) => NATIVE_PLATFORMS.includes(platform)),
		// Which platforms the icon and splash YAML templates configure.
		hasAndroid: platforms.includes("android"),
		hasIos: platforms.includes("ios"),
		hasMacos: platforms.includes("macos"),
		hasTodoApp: tree.exists("apps/todo-ui"),
		hasWeb: platforms.includes("web"),
		inStack: isStackWorkspace(tree),
		orgId,
		packageName,
		projectName: fileName,
		projectRoot,
		script: (name) => flutterScript(tree, name),
		// Lint wants imports in alphabetical order, and where the app's own package falls depends on its name.
		sortImports: (...statements) => statements.sort().join("\n"),
		title,
	});

	if (platforms.includes("web")) {
		// The image holds only the build and its server configuration. env/.env is this machine's.
		tree.write(
			joinPathFragments(projectRoot, ".dockerignore"),
			"*\n!build/deploy/nginx.conf\n!build/web\nbuild/web/assets/env/.env\n"
		);
	} else {
		for (const file of WEB_DEPLOY_FILES) {
			tree.delete(joinPathFragments(projectRoot, file));
		}
	}
	ignoreInBiome(tree, projectRoot);

	addOptionalTargets(tree, projectRoot, {
		platforms,
		syncApi: options.syncApi ?? false,
	});
	updateFallowIgnore(tree, { add: projectRoot });
	addRootDevDependencies(tree, [
		...(tree.exists("scripts/flutter/build-check.mjs") ? [] : ["@gentlemans-stack/scripts"]),
		...(tree.exists(BRAND_ASSETS) ? [] : ["@gentlemans-stack/brand-assets", "@gentlemans-stack/capture"]),
	]);
	await formatFiles(tree);

	if (options.skipFlutter) {
		return;
	}
	return () => setUpFlutter({ orgId, packageName, platforms, projectRoot, title, tree });
}

module.exports = { addPlistLocales, mobileAppGenerator };
