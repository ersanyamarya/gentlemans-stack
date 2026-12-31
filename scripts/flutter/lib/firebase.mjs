/**
 * The decisions of `firebase-setup.mjs`, without running anything: argument checks, the `flutterfire` arguments, the debug SHA-1,
 * the sign-in providers to deploy, and the local entry point of an app that keeps its real Firebase values out of git.
 *
 * Used by: `scripts/flutter/firebase-setup.mjs`.
 */
const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const SHA1_LINE = /^\s*SHA1:\s*(?<hash>[0-9A-F:]{59})\s*$/mu;
const COLONS = /:/gu;
const VALUE_FLAGS = ["--project", "--support-email"];
const SWITCHES = ["--dry-run"];

/** The app's files that hold a real project's values. The app's `.gitignore` decides whether they stay out of git. */
export const LOCAL_FILES = { entry: "lib/main.local.dart", options: "lib/firebase_options.local.dart" };

/** Reads `[app] --project <id> [--support-email <email>] [--dry-run]`; a flag takes its value after a space or `=`. */
export const parseFirebaseArgs = (args) => {
	const values = {};
	const positional = [];
	const rest = args.flatMap((arg) => {
		const at = arg.indexOf("=");
		return arg.startsWith("--") && at > 0 ? [arg.slice(0, at), arg.slice(at + 1)] : [arg];
	});
	for (let index = 0; index < rest.length; index += 1) {
		const arg = rest[index];
		if (VALUE_FLAGS.includes(arg)) {
			index += 1;
			values[arg] = rest[index];
		} else if (arg.startsWith("-")) {
			if (!SWITCHES.includes(arg)) {
				throw new Error(`Unknown option ${arg}. Run with --help for the options.`);
			}
		} else {
			positional.push(arg);
		}
	}
	const project = values["--project"];
	const supportEmail = values["--support-email"];
	if (!PROJECT_ID.test(project ?? "")) {
		throw new Error("--project needs a Firebase project id, for example --project my-app-1234.");
	}
	if (project.startsWith("demo-")) {
		throw new Error(`"${project}" is an emulator project (demo-): nothing can be registered in it.`);
	}
	if ("--support-email" in values && !EMAIL.test(supportEmail ?? "")) {
		throw new Error("--support-email needs an email address.");
	}
	return { app: positional[0], project, supportEmail };
};

/** The arguments of `flutterfire configure` for the platforms the app has. The ids are given, so it asks nothing. */
export const flutterfireArgs = ({ app, project }) => {
	const platforms = ["android", "ios", "macos", "web"].filter((platform) => app[platform]);
	if (platforms.length === 0) {
		throw new Error(`apps/${app.name} has no platform to register.`);
	}
	return [
		"configure",
		"--yes",
		`--project=${project}`,
		`--platforms=${platforms.join(",")}`,
		...(app.android ? [`--android-package-name=${app.android.applicationId}`] : []),
		...(app.ios ? [`--ios-bundle-id=${app.ios.bundleId}`] : []),
		...(app.macos ? [`--macos-bundle-id=${app.macos.bundleId}`] : []),
	];
};

/**
 * Whether an options file is the demo one. `flutterfire` edits an existing file and fails on one it did not write, so the demo file
 * goes first. A real one stays: it can hold what the owner added.
 */
export const isDemoOptions = (dart) => dart.includes("projectId: 'demo-");

/** The SHA-1 in the output of `keytool -list -v`, as lower-case hex without colons, which is how Firebase stores it. */
export const debugSha1 = (keytoolOutput) => {
	const hash = keytoolOutput.match(SHA1_LINE)?.groups.hash;
	if (!hash) {
		throw new Error("keytool printed no SHA1 line for the debug key.");
	}
	return hash.replace(COLONS, "").toLowerCase();
};

/** Firebase's id for the Android app with this package name. */
export const androidAppId = (apps, packageName) => {
	const found = apps.find((app) => app.platform === "ANDROID" && app.packageName === packageName);
	if (!found) {
		throw new Error(`Firebase lists no Android app ${packageName}, so the SHA-1 was not added.`);
	}
	return found.appId;
};

export const hasSha = (certificates, sha1) =>
	certificates.some(({ shaHash }) => shaHash.replace(COLONS, "").toLowerCase() === sha1);

/** The `firebase.json` that turns on email and Google sign-in. It holds an address, so it is only ever a temporary file. */
export const authConfig = ({ displayName, supportEmail }) => ({
	auth: {
		providers: {
			emailPassword: true,
			googleSignIn: { oAuthBrandDisplayName: displayName, supportEmail },
		},
	},
});

/** The entry point that starts the app with the local options instead of the committed demo ones. */
export const localEntry = (packageName) => {
	// Built from paths: the package build reads a line that starts with `import` as an import of this file.
	const imports = ["core/auth/sign_in/firebase_access.dart';", "firebase_options.local.dart';", "main.dart' as app;"];
	return [
		"// Written by firebase-setup and ignored by git: it starts the app on your own Firebase project.",
		...imports.map((path) => `import 'package:${packageName}/${path}`),
		"",
		"Future<void> main() {",
		"  firebaseOptionsOverride = DefaultFirebaseOptions.currentPlatform;",
		"  return app.main();",
		"}",
		"",
	].join("\n");
};

/** What no command can do, as lines to print. */
export const manualSteps = ({ app, authDeployed, project }) => {
	const providers = `https://console.firebase.google.com/project/${project}/authentication/providers`;
	return [
		...(authDeployed
			? []
			: [`Email and Google sign-in: run this again with --support-email <address>, or turn them on at ${providers}`]),
		`Apple: turn on the Apple provider at ${providers}`,
		...(app.web || app.android
			? [
					`Apple on web and Android: in the Apple developer account make a Services ID with the return URL https://${project}.firebaseapp.com/__/auth/handler and a Sign in with Apple key, then enter both in the Apple provider`,
				]
			: []),
		...(app.ios || app.macos
			? ["Google on iOS and macOS: add the reversed iosClientId of the Firebase options as a URL scheme in Info.plist"]
			: []),
		...(app.android
			? ["Google on Android: pass --dart-define=GOOGLE_SERVER_CLIENT_ID=<web client id>, and add the SHA-1 of your release key"]
			: []),
	];
};
