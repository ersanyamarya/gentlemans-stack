/**
 * Build the release store artifacts of a Flutter app.
 *
 * Builds an Android App Bundle (`.aab`), an iOS IPA and/or a Mac App Store package (`.pkg`), all obfuscated with split debug
 * info. The artifacts are copied to `dist/<app>/release` and the symbols go to `dist/<app>/symbols`.
 *
 * An app with flavors is built as `production`: the services' addresses come from the environment variables `IAM_BASE_URL`,
 * `TODO_BASE_URL` and `WEB_APP_URL` (or the app's `env/.env`), and `lib/main.production.local.dart` is the entry point when it
 * exists. The app's own build check fails a local address.
 *
 * Used by: the `bundle` target of every generated Flutter app.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { APP_ARGUMENT, crashlyticsUpload, REPO_ROOT, resolveApp } from "./lib/app.mjs";
import { DRY_RUN, run, step } from "./lib/devices.mjs";

const PRIVATE_HOST = /^https:\/\/(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/u;
const BLANK_SIGNING_VALUE = /^(?:storePassword|keyPassword|keyAlias)=\s*$/mu;

const HELP = {
	description:
		"Build release store artifacts for a Flutter app: an Android App Bundle (.aab), an iOS IPA and/or a Mac App Store package (.pkg). All are obfuscated with split debug info, copied to dist/<app>/release, and the symbols go to dist/<app>/symbols.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: APP_ARGUMENT, flag: "[app]" },
		{ description: "Build the Android App Bundle (.aab).", flag: "--appbundle" },
		{ description: "Build the iOS IPA (.ipa), one file for iPhone and iPad.", flag: "--ipa" },
		{ description: "Build the signed Mac App Store package (.pkg). Needs a macos/ target.", flag: "--macos" },
		{ description: "Build every platform the app has.", flag: "--all" },
		{ description: "Print the commands without running them.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/build-bundles.mjs [app] [--appbundle] [--ipa] [--macos] [--all] [--dry-run]",
};

const KNOWN_FLAGS = new Set(["--appbundle", "--ipa", "--macos", "--all", "--dry-run"]);
const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const flags = new Set(args.filter((arg) => arg.startsWith("-")));
for (const flag of flags) {
	if (!KNOWN_FLAGS.has(flag)) {
		throw new Error(`Unknown option: ${flag}`);
	}
}
const all = flags.has("--all");
const want = {
	appbundle: all || flags.has("--appbundle"),
	ipa: all || flags.has("--ipa"),
	macos: all || flags.has("--macos"),
};
if (!(want.appbundle || want.ipa || want.macos)) {
	printHelp(HELP);
	throw new Error("Pick at least one of --appbundle, --ipa, --macos or --all.");
}

const app = resolveApp(args.find((arg) => !arg.startsWith("-")));
if ((want.appbundle && !app.android) || (want.ipa && !app.ios) || (want.macos && !app.macos)) {
	throw new Error(`apps/${app.name} has no target for the requested platform(s).`);
}

/**
 * .env is bundled as an asset, so a release build ships whatever API_BASE_URL says. An unset value is allowed; a set one
 * must be a public https:// address.
 */
const checkApiBaseUrl = () => {
	const url = app.env?.API_BASE_URL;
	if (!url) {
		return;
	}
	const isPrivate = PRIVATE_HOST.test(url);
	if (!url.startsWith("https://") || isPrivate) {
		throw new Error(`API_BASE_URL is '${url}' in apps/${app.name}/.env. A release build needs a public https:// address.`);
	}
	step(`Release builds will call ${url}`);
};

const flavored = Boolean(app.flavor);
const PRODUCTION_ENTRY = "lib/main.production.local.dart";
const productionArgs = flavored
	? [
			"--flavor",
			"production",
			...(existsSync(join(app.root, PRODUCTION_ENTRY)) ? [`--target=${PRODUCTION_ENTRY}`] : []),
			...["IAM_BASE_URL", "TODO_BASE_URL", "WEB_APP_URL"]
				.filter((name) => process.env[name])
				.map((name) => `--dart-define=${name}=${process.env[name]}`),
		]
	: [];
const releaseArgs = (symbols) => ["--release", ...productionArgs, "--obfuscate", `--split-debug-info=${symbols}`];

/** The first file or directory under `dir` (searched recursively) whose name ends with `suffix`. */
const findNamed = (dir, suffix) => {
	if (!existsSync(dir)) {
		return;
	}
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.name.endsWith(suffix)) {
			return path;
		}
		if (entry.isDirectory()) {
			const found = findNamed(path, suffix);
			if (found) {
				return found;
			}
		}
	}
};

const requireArtifact = (dir, suffix) => {
	const found = findNamed(dir, suffix);
	if (!found) {
		throw new Error(`Build succeeded but no ${suffix} was found in ${dir}`);
	}
	return found;
};

/** Copies the build output named `suffix` into `release`. Under --dry-run it only prints the copy. */
const copyArtifact = (dir, suffix, release) => {
	if (DRY_RUN) {
		console.log(`[dry-run] copy *${suffix} from ${dir} to ${release}`);
		return;
	}
	const found = requireArtifact(dir, suffix);
	copyFileSync(found, join(release, found.split("/").pop()));
};

const zipDsyms = (sourceDir, target) => {
	if (existsSync(join(sourceDir, "dSYMs"))) {
		execFileSync("zip", ["-r", target, "dSYMs"], { cwd: sourceDir, stdio: "ignore" });
		step(`dSYMs zipped to ${target}`);
	} else {
		console.warn(`  No dSYMs in ${sourceDir}; native crash symbolication will not be available for it.`);
	}
};

const warnUnsignedAndroid = () => {
	// A flavored app's own Gradle check stops a production release without a key.
	if (flavored) {
		return;
	}
	const props = join(app.root, "android/key.properties");
	if (!existsSync(props)) {
		console.warn("  No android/key.properties: the release build falls back to a debug signing config.");
		console.warn("  The .aab will install locally but Play Store will reject the upload.");
	} else if (BLANK_SIGNING_VALUE.test(readFileSync(props, "utf8"))) {
		console.warn("  android/key.properties has a blank password or alias. Play Store will reject the upload.");
	}
};

/** Dart symbols for Android go to Crashlytics. Skipped when the app has no Firebase config or no Firebase CLI. */
const uploadCrashlyticsSymbols = (symbols) => {
	const plan = crashlyticsUpload(app);
	if (!plan.upload) {
		console.warn(`  Skipping the Crashlytics Dart symbol upload: ${plan.reason}.`);
		return;
	}
	try {
		execFileSync("firebase", ["--version"], { stdio: "ignore" });
	} catch {
		console.warn("  Firebase CLI not found: skipping the Crashlytics Dart symbol upload.");
		return;
	}
	const appId = JSON.parse(readFileSync(app.firebase, "utf8")).client?.[0]?.client_info?.mobilesdk_app_id;
	if (!appId) {
		console.warn("  Could not read the Android Firebase app id: skipping the Crashlytics upload.");
		return;
	}
	try {
		run("firebase", ["crashlytics:symbols:upload", `--app=${appId}`, symbols]);
	} catch {
		console.warn("  Crashlytics symbol upload failed. Obfuscated Android Dart traces stay unreadable until you re-run it.");
	}
};

const buildAppBundle = (release, symbols) => {
	step("Building Android App Bundle (.aab)...");
	warnUnsignedAndroid();
	run("flutter", ["build", "appbundle", ...releaseArgs(symbols)], app.root);
	copyArtifact(join(app.root, "build/app/outputs/bundle", flavored ? "productionRelease" : "release"), ".aab", release);
	step(`Android App Bundle copied to ${release}`);
	uploadCrashlyticsSymbols(symbols);
};

const buildIpa = (release, symbols) => {
	step("Building iOS IPA (.ipa)...");
	run("flutter", ["build", "ipa", ...releaseArgs(symbols)], app.root);
	copyArtifact(join(app.root, "build/ios/ipa"), ".ipa", release);
	step(`iOS IPA copied to ${release}`);
	const archive = findNamed(join(app.root, "build/ios/archive"), ".xcarchive");
	if (archive) {
		zipDsyms(archive, join(release, "dSYMs.zip"));
	}
};

const buildMacos = (release, symbols) => {
	step("Building Mac App Store package (.pkg)...");
	const team = app.ios?.developmentTeam;
	if (!team) {
		throw new Error("No DEVELOPMENT_TEAM in ios/Runner.xcodeproj; the macOS export needs it.");
	}
	run("flutter", ["build", "macos", ...releaseArgs(symbols)], app.root);

	const macosDir = join(app.root, "macos");
	const archivePath = join(app.root, "build/macos", `${app.macos.appName}.xcarchive`);
	const exportPath = join(app.root, "build/macos/export");
	const exportOptions = join(app.root, "build/macos/export-options.plist");
	rmSync(archivePath, { force: true, recursive: true });
	rmSync(exportPath, { force: true, recursive: true });
	mkdirSync(join(app.root, "build/macos"), { recursive: true });
	writeFileSync(
		exportOptions,
		`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
	<key>method</key><string>app-store-connect</string>
	<key>teamID</key><string>${team}</string>
	<key>signingStyle</key><string>automatic</string>
	<key>destination</key><string>export</string>
</dict></plist>
`
	);

	run(
		"xcodebuild",
		[
			"-workspace",
			"Runner.xcworkspace",
			"-scheme",
			flavored ? "Production" : "Runner",
			"-configuration",
			flavored ? "Release-production" : "Release",
			"-archivePath",
			archivePath,
			"-allowProvisioningUpdates",
			"archive",
		],
		macosDir
	);
	run(
		"xcodebuild",
		[
			"-exportArchive",
			"-archivePath",
			archivePath,
			"-exportOptionsPlist",
			exportOptions,
			"-exportPath",
			exportPath,
			"-allowProvisioningUpdates",
		],
		macosDir
	);
	copyArtifact(exportPath, ".pkg", release);
	step(`macOS package copied to ${release}`);
	zipDsyms(archivePath, join(release, "dSYMs-macos.zip"));
};

checkApiBaseUrl();

const releaseDir = join(REPO_ROOT, "dist", app.name, "release");
const symbolsDir = join(REPO_ROOT, "dist", app.name, "symbols");
rmSync(releaseDir, { force: true, recursive: true });
rmSync(symbolsDir, { force: true, recursive: true });
mkdirSync(releaseDir, { recursive: true });
mkdirSync(symbolsDir, { recursive: true });

run("flutter", ["pub", "get"], app.root);

if (want.appbundle) {
	buildAppBundle(releaseDir, symbolsDir);
}
if (want.ipa) {
	buildIpa(releaseDir, symbolsDir);
}
if (want.macos) {
	buildMacos(releaseDir, symbolsDir);
}

step(`All selected builds completed. Artifacts are in ${releaseDir}, debug symbols in ${symbolsDir}.`);
