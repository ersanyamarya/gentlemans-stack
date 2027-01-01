// What `flutter create` does not set up: a `development` and a `production` flavor that install side by side, Android
// release signing, and a check of the production addresses in the native build. apps/todo-mobile has the same by hand, and
// drift.spec.js compares the two.
const { createHash } = require("node:crypto");
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");

const FLAVORS = ["development", "production"];
const ANDROID_BLOCK = /^android \{$/mu;
const DEFAULT_CONFIG_BLOCK = /^ {4}defaultConfig \{$/mu;
const BUILD_TYPES_BLOCK = /\n {4}buildTypes \{\n {8}release \{\n[\s\S]*?\n {8}\}\n {4}\}\n/u;
const KOTLIN_BLOCK = /^kotlin \{$/mu;
const RUNNER_CONFIGURATIONS =
	/\/\* Build configuration list for PBXNativeTarget "Runner" \*\/ = \{[\s\S]*?buildConfigurations = \((?<ids>[\s\S]*?)\);/u;
const CONFIGURATION_NAME = /\t\t\tname = \w+;\n\t\t\};\n$/u;
const CONFIGURATION_ENTRY = /(?<head>\/\* Runner \*\/ = \{\n\t\t\tisa = PBXNativeTarget;\n[\s\S]*?buildPhases = \(\n)/u;
const RUNNER_BUILD_PHASES = /PRODUCT_BUNDLE_IDENTIFIER = (?<id>[^;\s]+)/u;
const BUNDLE_ID = /(?<key><key>CFBundleDisplayName<\/key>\s*<string>)[^<]*/u;
const ANDROID_LABEL = /android:label="[^"]*"/u;
const CHECK_PHASE = "Check production config";
const CHECK_SCRIPT = '"\\"$FLUTTER_ROOT/bin/dart\\" \\"$PROJECT_DIR/../tool/check_build_config.dart\\" --xcode\\n"';
const GITIGNORE =
	'\n# Release signing (README, "Release signing"). android/.gitignore already lists key.properties and keystores.\n/signing-backup/\n';

/** A changed `flutter create` template must stop the generator, not leave a flavor half set up. */
const replace = (text, search, replacement, file) => {
	const result = text.replace(search, replacement);
	if (result === text) {
		throw new Error(`Could not set up the flavors: ${file} from flutter create does not look as expected (${search}).`);
	}
	return result;
};

const signing = () => `    // resValue below, for the name under the icon.
    buildFeatures {
        resValues = true
    }

    signingConfigs {
        create("release") {
            if (keyPropertiesFile.exists()) {
                storeFile = file(keyProperties.getProperty("storeFile"))
                storePassword = keyProperties.getProperty("storePassword")
                keyAlias = keyProperties.getProperty("keyAlias")
                keyPassword = keyProperties.getProperty("keyPassword")
            }
        }
    }

`;

const productFlavors = (title) => `
    // \`development\` is the default (pubspec.yaml) and installs beside \`production\`. A release build type has no signing
    // config of its own, so each flavor's applies to it; debug and profile builds always use the debug key.
    flavorDimensions += "environment"
    productFlavors {
        create("development") {
            dimension = "environment"
            applicationIdSuffix = ".dev"
            resValue("string", "app_name", "${title} Dev")
            signingConfig = signingConfigs.getByName("debug")
        }
        create("production") {
            dimension = "environment"
            resValue("string", "app_name", "${title}")
            signingConfig = signingConfigs.getByName("release")
        }
    }
`;

const KEY_PROPERTIES = `// The release key (README, "Release signing"). The file is ignored by git and points at a keystore outside the repository.
val keyPropertiesFile = rootProject.file("key.properties")
val keyProperties = Properties().apply {
    if (keyPropertiesFile.exists()) keyPropertiesFile.inputStream().use { load(it) }
}

`;

const CHECK_TASK = `// Every production build checks its addresses, and a release one needs the release key.
val checkProductionConfig = tasks.register<Exec>("checkProductionConfig") {
    val local = Properties().apply { rootProject.file("local.properties").inputStream().use { load(it) } }
    val windows = System.getProperty("os.name").startsWith("Windows")
    workingDir = file("../..")
    commandLine(
        "\${local.getProperty("flutter.sdk")}/bin/\${if (windows) "dart.bat" else "dart"}",
        "tool/check_build_config.dart",
        "--production",
        "--dart-defines", (project.findProperty("dart-defines") ?: "").toString(),
    )
}

tasks.configureEach {
    if (name.startsWith("preProduction") && name.endsWith("Build")) dependsOn(checkProductionConfig)
    if (name == "preProductionReleaseBuild") {
        val signed = keyPropertiesFile.exists()
        doFirst {
            if (!signed) {
                throw GradleException("A production release needs android/key.properties (README, \\"Release signing\\").")
            }
        }
    }
}

`;

const setUpGradle = (gradle, title) => {
	const file = "android/app/build.gradle.kts";
	let text = `import java.util.Properties\n\n${gradle}`;
	text = replace(text, ANDROID_BLOCK, `${KEY_PROPERTIES}android {`, file);
	text = replace(text, DEFAULT_CONFIG_BLOCK, `${signing()}    defaultConfig {`, file);
	text = replace(text, BUILD_TYPES_BLOCK, productFlavors(title), file);
	return replace(text, KOTLIN_BLOCK, `${CHECK_TASK}kotlin {`, file);
};

/** A new Xcode object ID that stays the same from run to run. */
const objectId = (seed) => createHash("sha256").update(seed).digest("hex").slice(0, 24).toUpperCase();

const withSettings = (block, settings) =>
	Object.entries(settings).reduce((result, [key, value]) => {
		const line = `\t\t\t\t${key} = ${value};\n`;
		const existing = new RegExp(`^\\t{4}${key} = .*;\\n`, "mu");
		return existing.test(result)
			? result.replace(existing, () => line)
			: result.replace("buildSettings = {\n", () => `buildSettings = {\n${line}`);
	}, block);

/** The build configurations the app target of the project builds with. */
const appConfigurationIds = (pbxproj, file) => {
	const list = pbxproj.match(RUNNER_CONFIGURATIONS);
	if (!list) {
		throw new Error(`Could not set up the flavors: no build configurations of the Runner target in ${file}.`);
	}
	return new Set(list.groups.ids.match(/[0-9A-F]{24}/gu));
};

/** The settings that make one flavor of the app its own app, beside the other. */
const appSettings = ({ bundleId, flavor, packageName, platform }) => {
	const development = flavor === "development";
	const id = development ? `${bundleId}.dev` : bundleId;
	if (platform === "ios") {
		return { APP_NAME_SUFFIX: development ? '" Dev"' : '""', PRODUCT_BUNDLE_IDENTIFIER: id };
	}
	// macOS names the bundle after the product, so the development app needs a name of its own.
	return development ? { PRODUCT_BUNDLE_IDENTIFIER: id, PRODUCT_NAME: `${packageName}_dev` } : {};
};

/**
 * Gives every Debug, Release and Profile configuration a `-development` and a `-production` copy, as `flutter build
 * --flavor` expects, and adds the production check before the app target's other build phases.
 */
const setUpXcodeProject = (pbxproj, { bundleId, packageName, platform }) => {
	const file = `${platform}/Runner.xcodeproj/project.pbxproj`;
	const appIds = appConfigurationIds(pbxproj, file);
	const copies = new Map();
	const configuration =
		/^\t\t(?<id>[0-9A-F]{24}) \/\* (?<name>Debug|Release|Profile) \*\/ = \{\n\t\t\tisa = XCBuildConfiguration;\n[\s\S]*?^\t\t\};\n/gmu;
	let text = pbxproj.replace(configuration, (block, id, name) => {
		const added = FLAVORS.map((flavor) => {
			const copyId = objectId(`${platform}:${id}:${flavor}`);
			copies.set(id, [...(copies.get(id) ?? []), `\t\t\t\t${copyId} /* ${name}-${flavor} */,\n`]);
			const copy = block.replace(id, copyId).replace(`/* ${name} */`, `/* ${name}-${flavor} */`);
			const renamed = copy.replace(CONFIGURATION_NAME, `\t\t\tname = "${name}-${flavor}";\n\t\t};\n`);
			return appIds.has(id) ? withSettings(renamed, appSettings({ bundleId, flavor, packageName, platform })) : renamed;
		});
		return block + added.join("");
	});
	if (copies.size === 0) {
		throw new Error(`Could not set up the flavors: no build configurations in ${file}.`);
	}
	text = text.replace(/^\t{4}(?<id>[0-9A-F]{24}) \/\* \w+ \*\/,\n/gmu, (line, id) => line + (copies.get(id)?.join("") ?? ""));

	const phaseId = objectId(`${platform}:${CHECK_PHASE}`);
	const phase = `\t\t${phaseId} /* ${CHECK_PHASE} */ = {\n\t\t\tisa = PBXShellScriptBuildPhase;\n\t\t\talwaysOutOfDate = 1;\n\t\t\tbuildActionMask = 2147483647;\n\t\t\tfiles = (\n\t\t\t);\n\t\t\tinputFileListPaths = (\n\t\t\t);\n\t\t\tinputPaths = (\n\t\t\t);\n\t\t\tname = "${CHECK_PHASE}";\n\t\t\toutputFileListPaths = (\n\t\t\t);\n\t\t\toutputPaths = (\n\t\t\t);\n\t\t\trunOnlyForDeploymentPostprocessing = 0;\n\t\t\tshellPath = /bin/sh;\n\t\t\tshellScript = ${CHECK_SCRIPT};\n\t\t};\n`;
	text = replace(
		text,
		"/* Begin PBXShellScriptBuildPhase section */\n",
		`/* Begin PBXShellScriptBuildPhase section */\n${phase}`,
		file
	);
	return replace(text, CONFIGURATION_ENTRY, `$<head>\t\t\t\t${phaseId} /* ${CHECK_PHASE} */,\n`, file);
};

const flavorScheme = (scheme, flavor) =>
	scheme.replace(/buildConfiguration = "(?<name>\w+)"/gu, `buildConfiguration = "$<name>-${flavor}"`);

const edit = (file, change) => writeFileSync(file, change(readFileSync(file, "utf8")));

const setUpApple = (cwd, platform, { packageName, title }) => {
	const project = path.join(cwd, platform, "Runner.xcodeproj/project.pbxproj");
	// macOS keeps its bundle ID in an xcconfig, iOS in the project itself.
	const source = platform === "macos" ? path.join(cwd, "macos/Runner/Configs/AppInfo.xcconfig") : project;
	const bundleId = readFileSync(source, "utf8").match(RUNNER_BUILD_PHASES)?.groups.id;
	if (!bundleId) {
		throw new Error(`Could not set up the flavors: no bundle ID in ${source}.`);
	}
	edit(project, (text) => setUpXcodeProject(text, { bundleId, packageName, platform }));
	const schemes = path.join(cwd, platform, "Runner.xcodeproj/xcshareddata/xcschemes");
	const runner = readFileSync(path.join(schemes, "Runner.xcscheme"), "utf8");
	for (const flavor of FLAVORS) {
		const name = `${flavor[0].toUpperCase()}${flavor.slice(1)}.xcscheme`;
		writeFileSync(path.join(schemes, name), flavorScheme(runner, flavor));
	}
	if (platform === "ios") {
		edit(path.join(cwd, "ios/Runner/Info.plist"), (text) =>
			replace(text, BUNDLE_ID, `$<key>${title}$$(APP_NAME_SUFFIX)`, "ios/Runner/Info.plist")
		);
	}
};

/** Applies the flavors, signing and production check to the platform folders `flutter create` wrote in `cwd`. */
const setUpNative = (cwd, { packageName, platforms, title }) => {
	if (platforms.includes("android")) {
		edit(path.join(cwd, "android/app/build.gradle.kts"), (text) => setUpGradle(text, title));
		const manifest = "android/app/src/main/AndroidManifest.xml";
		edit(path.join(cwd, manifest), (text) => replace(text, ANDROID_LABEL, 'android:label="@string/app_name"', manifest));
	}
	for (const platform of ["ios", "macos"]) {
		if (platforms.includes(platform)) {
			setUpApple(cwd, platform, { packageName, title });
		}
	}
	const gitignore = path.join(cwd, ".gitignore");
	if (existsSync(gitignore)) {
		appendFileSync(gitignore, GITIGNORE);
	}
};

module.exports = { CHECK_SCRIPT, CHECK_TASK, flavorScheme, setUpGradle, setUpNative, setUpXcodeProject };
