/**
 * Resolves a Flutter app under `apps/` (folder, bundle ids, platforms) from its own files, so no script hardcodes an app.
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

	const applicationId = firstMatch(readText(join(root, "android/app/build.gradle.kts")), APPLICATION_ID);
	const activity = launchActivity(readText(join(root, "android/app/src/main/AndroidManifest.xml")));
	const namespace = firstMatch(readText(join(root, "android/app/build.gradle.kts")), NAMESPACE);
	// `am start` resolves a leading-dot activity against the applicationId, but the manifest resolves it against the namespace.
	const fullActivity = activity?.startsWith(".") && namespace ? `${namespace}${activity}` : activity;
	const debugId = `${applicationId}${firstMatch(readText(join(root, "android/app/build.gradle.kts")), DEBUG_ID_SUFFIX) ?? ""}`;
	const android =
		applicationId && activity
			? {
					applicationId,
					debugLaunchComponent: `${debugId}/${fullActivity}`,
					launchComponent: `${applicationId}/${fullActivity}`,
					root,
				}
			: null;

	const pbxproj = readText(join(root, "ios/Runner.xcodeproj/project.pbxproj")) ?? "";
	const bundleIds = [...pbxproj.matchAll(BUNDLE_ID)].map((match) => match[1]);
	const bundleId = bundleIds.find((id) => !TEST_BUNDLE_ID.test(id));
	const ios = bundleId ? { bundleId, developmentTeam: firstMatch(pbxproj, DEVELOPMENT_TEAM), root } : null;

	const appInfo = readText(join(root, "macos/Runner/Configs/AppInfo.xcconfig"));
	const macosName = firstMatch(appInfo, MACOS_PRODUCT_NAME);
	const macos = macosName ? { appName: macosName, bundleId: firstMatch(appInfo, MACOS_BUNDLE_ID), root } : null;
	const web = existsSync(join(root, "web/index.html")) ? { root } : null;

	const envText = readText(join(root, ".env"));

	return {
		android,
		buildName: firstMatch(pubspec, PUBSPEC_VERSION),
		buildRunner: BUILD_RUNNER.test(pubspec),
		crashlytics: dependsOnCrashlytics(pubspec),
		displayName: firstMatch(readText(join(root, "ios/Runner/Info.plist")), DISPLAY_NAME),
		env: envText === undefined ? undefined : parseEnv(envText),
		firebase: existsSync(join(root, "android/app/google-services.json"))
			? join(root, "android/app/google-services.json")
			: undefined,
		ios,
		macos,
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
