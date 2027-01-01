/**
 * Resolves a Flutter app under `apps/` (folder, bundle ids, platforms) from its own files, so no script hardcodes an app.
 * An app with `development` and `production` flavors keeps its production ids in `applicationId` and `bundleId`, and has
 * `flavor: "development"`, the one a plain `flutter build` makes.
 *
 * Also exports `REPO_ROOT`, `APP_ARGUMENT`, `parseEnv` and `parseApp`.
 *
 * Used by: every script in `scripts/flutter/`.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../../lib/help.mjs";
import { findProjectRoot, requireSetting } from "../../lib/project.mjs";

export const REPO_ROOT = findProjectRoot();
export const APP_ARGUMENT = "Flutter app under apps/ (default: defaultApp in gentlemans-stack.config.json).";

const APPLICATION_ID = /applicationId\s*=\s*"(?<id>[^"]+)"/u;
const DEBUG_ID_SUFFIX = /\bdebug\s*\{[^}]*?applicationIdSuffix\s*=\s*"(?<suffix>[^"]*)"/u;
const PRODUCTION_FLAVOR = /create\("production"\)/u;
const DEFAULT_FLAVOR = /^\s+default-flavor:\s*development\b/mu;
const DEVELOPMENT_ID_SUFFIX = /create\("development"\)\s*\{[^}]*?applicationIdSuffix\s*=\s*"(?<suffix>[^"]*)"/u;
/** The `PRODUCT_NAME` of a macOS development configuration; other targets set `$(TARGET_NAME)`. */
const MACOS_DEVELOPMENT_NAME = /PRODUCT_NAME = "?(?<name>[^$";\n][^";\n]*)"?;/u;
const DEVELOPMENT_BUNDLE_ID = /\.dev$/u;
/** A build setting inside a display name, such as the suffix a development build adds. */
const BUILD_SETTING = /\$\([^)]*\)/gu;
const NAMESPACE = /namespace\s*=\s*"(?<namespace>[^"]+)"/u;
const ACTIVITY = /<activity\b[^>]*android:name="(?<name>[^"]+)"[^>]*>(?<body>[\s\S]*?)<\/activity>/gu;
const BUNDLE_ID = /PRODUCT_BUNDLE_IDENTIFIER = "?(?<id>[^";\n]+)"?;/gu;
const TEST_BUNDLE_ID = /tests?$/iu;
const DEVELOPMENT_TEAM = /DEVELOPMENT_TEAM = "?(?<team>[A-Z0-9]+)"?;/u;
const MACOS_PRODUCT_NAME = /^PRODUCT_NAME\s*=\s*(?<name>.+?)\s*$/mu;
const MACOS_BUNDLE_ID = /^PRODUCT_BUNDLE_IDENTIFIER\s*=\s*(?<id>\S+)/mu;
const DISPLAY_NAME = /<key>CFBundleDisplayName<\/key>\s*<string>(?<name>[^<]+)<\/string>/u;
const PUBSPEC_VERSION = /^version:\s*(?<version>[^\s+]+)/mu;
const SWAGGER_PARSER = /^\s+swagger_parser:/mu;
const BUILD_RUNNER = /^\s+build_runner:/mu;
const ENV_LINE = /^(?<key>[A-Z_][A-Z0-9_]*)=(?<value>.*)$/u;
const QUOTES = /^["']|["']$/gu;

const readText = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

const firstMatch = (text, pattern) => text?.match(pattern)?.[1];

/** Android launch component: the activity whose intent-filter declares MAIN. `.Foo` stays relative for `am start`. */
const launchActivity = (manifest) => {
	if (!manifest) {
		return;
	}
	for (const match of manifest.matchAll(ACTIVITY)) {
		if (match[2].includes("android.intent.action.MAIN")) {
			return match[1];
		}
	}
};

/** KEY=value lines of a dotenv file; the last definition wins, quotes and spaces are stripped. */
export const parseEnv = (text) => {
	const env = {};
	for (const line of text.split("\n")) {
		const match = line.match(ENV_LINE);
		if (match) {
			env[match[1]] = match[2].trim().replace(QUOTES, "");
		}
	}
	return env;
};

const readAndroid = (root, flavor) => {
	const gradle = readText(join(root, "android/app/build.gradle.kts"));
	const applicationId = firstMatch(gradle, APPLICATION_ID);
	const activity = launchActivity(readText(join(root, "android/app/src/main/AndroidManifest.xml")));
	const namespace = firstMatch(gradle, NAMESPACE);
	// `am start` resolves a leading-dot activity against the applicationId, but the manifest resolves it against the namespace.
	const fullActivity = activity?.startsWith(".") && namespace ? `${namespace}${activity}` : activity;
	const developmentId = `${applicationId}${(flavor && firstMatch(gradle, DEVELOPMENT_ID_SUFFIX)) || ""}`;
	const debugId = `${developmentId}${firstMatch(gradle, DEBUG_ID_SUFFIX) ?? ""}`;
	return applicationId && activity
		? {
				applicationId,
				debugLaunchComponent: `${debugId}/${fullActivity}`,
				developmentId,
				launchComponent: `${developmentId}/${fullActivity}`,
				root,
			}
		: null;
};

const readIos = (root, flavor) => {
	const pbxproj = readText(join(root, "ios/Runner.xcodeproj/project.pbxproj")) ?? "";
	const bundleIds = [...pbxproj.matchAll(BUNDLE_ID)].map((match) => match[1]).filter((id) => !TEST_BUNDLE_ID.test(id));
	const bundleId = bundleIds.find((id) => !(flavor && DEVELOPMENT_BUNDLE_ID.test(id)));
	const developmentBundleId = (flavor && bundleIds.find((id) => DEVELOPMENT_BUNDLE_ID.test(id))) || bundleId;
	return bundleId ? { bundleId, developmentBundleId, developmentTeam: firstMatch(pbxproj, DEVELOPMENT_TEAM), root } : null;
};

const readMacos = (root, flavor) => {
	const appInfo = readText(join(root, "macos/Runner/Configs/AppInfo.xcconfig"));
	const macosName = firstMatch(appInfo, MACOS_PRODUCT_NAME);
	const macosId = firstMatch(appInfo, MACOS_BUNDLE_ID);
	const macosProject = readText(join(root, "macos/Runner.xcodeproj/project.pbxproj"));
	return macosName
		? {
				appName: macosName,
				bundleId: macosId,
				developmentAppName: (flavor && firstMatch(macosProject, MACOS_DEVELOPMENT_NAME)) || macosName,
				developmentBundleId: flavor ? `${macosId}.dev` : macosId,
				root,
			}
		: null;
};

/**
 * Reads a Flutter app's identifiers from its own files, so no script hardcodes an app.
 * Platforms the app does not have come back as `null`.
 */
const CRASHLYTICS_DEPENDENCY = /^\s*firebase_crashlytics\s*:/mu;

/** Whether a pubspec lists firebase_crashlytics. `flutterfire configure` writes google-services.json for any Firebase app, so the file alone does not say the app reports crashes. */
export const dependsOnCrashlytics = (pubspec) => CRASHLYTICS_DEPENDENCY.test(pubspec);

/** Whether Dart symbols go to Crashlytics, and why not when they do not. The upload needs the dependency and the Android config file that holds the app id. */
export const crashlyticsUpload = ({ crashlytics, firebase }) => {
	if (!crashlytics) {
		return { reason: "the app does not depend on firebase_crashlytics", upload: false };
	}
	if (!firebase) {
		return { reason: "no android/app/google-services.json to read the Android app id from", upload: false };
	}
	return { reason: undefined, upload: true };
};

export const resolveApp = (given) => {
	const name = given ?? requireSetting({ flag: "[app]", key: "defaultApp", root: REPO_ROOT });
	const root = join(REPO_ROOT, "apps", name);
	const pubspec = readText(join(root, "pubspec.yaml"));
	if (!pubspec) {
		throw new Error(`No Flutter app at apps/${name} (missing pubspec.yaml).`);
	}

	const gradle = readText(join(root, "android/app/build.gradle.kts"));
	// An app without Android has no gradle file to say so; the pubspec names the default flavor.
	const flavor = PRODUCTION_FLAVOR.test(gradle ?? "") || DEFAULT_FLAVOR.test(pubspec) ? "development" : undefined;
	const web = existsSync(join(root, "web/index.html")) ? { root } : null;

	const envText = readText(join(root, ".env"));

	return {
		android: readAndroid(root, flavor),
		buildName: firstMatch(pubspec, PUBSPEC_VERSION),
		buildRunner: BUILD_RUNNER.test(pubspec),
		crashlytics: dependsOnCrashlytics(pubspec),
		displayName: firstMatch(readText(join(root, "ios/Runner/Info.plist")), DISPLAY_NAME)?.replace(BUILD_SETTING, ""),
		env: envText === undefined ? undefined : parseEnv(envText),
		firebase: existsSync(join(root, "android/app/google-services.json"))
			? join(root, "android/app/google-services.json")
			: undefined,
		flavor,
		ios: readIos(root, flavor),
		macos: readMacos(root, flavor),
		name,
		root,
		swaggerParser: SWAGGER_PARSER.test(pubspec),
		web,
	};
};

/** Prints `help` and exits on `--help`; otherwise resolves the app named by the first non-flag argument. */
export const parseApp = (help) => {
	const args = process.argv.slice(2);
	if (isHelpRequested(args)) {
		printHelp(help);
		process.exit(0);
	}
	return resolveApp(args.find((arg) => !arg.startsWith("-")));
};
