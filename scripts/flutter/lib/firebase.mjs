/**
 * The decisions of `firebase-setup.mjs`, without running anything: argument checks, the `flutterfire` arguments, the debug SHA-1,
 * the sign-in providers to deploy, and the local entry points of an app that keeps its real Firebase values out of git. An app
 * with flavors has one Firebase project for `development` and another for `production`.
 *
 * Used by: `scripts/flutter/firebase-setup.mjs`.
 */
const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const SHA1_LINE = /^\s*SHA1:\s*(?<hash>[0-9A-F:]{59})\s*$/mu;
const COLONS = /:/gu;
const IOS_CLIENT_ID = /iosClientId:\s*['"](?<id>[^'"]+)\.apps\.googleusercontent\.com['"]/u;
/** `client_type` of a web client in google-services.json. */
const WEB_CLIENT = 3;
const VALUE_FLAGS = ["--environment", "--project", "--support-email"];
const ENVIRONMENTS = ["development", "production"];
const SWITCHES = ["--dry-run"];

/** The app's files that hold a real project's values. The app's `.gitignore` decides whether they stay out of git. */
export const LOCAL_FILES = { entry: "lib/main.local.dart", options: "lib/firebase_options.local.dart" };
const PRODUCTION_FILES = { entry: "lib/main.production.local.dart", options: "lib/firebase_options.production.local.dart" };

export const localFiles = (environment) => (environment === "production" ? PRODUCTION_FILES : LOCAL_FILES);

/** Reads `[app] --project <id> [--environment <name>] [--support-email <email>] [--dry-run]`; a flag takes its value after a space or `=`. */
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
	const environment = values["--environment"];
	if ("--environment" in values && !ENVIRONMENTS.includes(environment)) {
		throw new Error(`--environment is ${ENVIRONMENTS.join(" or ")}.`);
	}
	return { app: positional[0], environment, project, supportEmail };
};

/** The ids to register: an app with flavors has its own ones for development. */
export const platformIds = ({ app, environment }) => {
	const development = app.flavor && environment !== "production";
	return {
		android: development ? app.android?.developmentId : app.android?.applicationId,
		ios: development ? app.ios?.developmentBundleId : app.ios?.bundleId,
		macos: development ? app.macos?.developmentBundleId : app.macos?.bundleId,
	};
};

/** The arguments of `flutterfire configure` for the platforms the app has. The ids are given, so it asks nothing. */
export const flutterfireArgs = ({ app, environment, project }) => {
	const ids = platformIds({ app, environment });
	const platforms = ["android", "ios", "macos", "web"].filter((platform) => app[platform]);
	if (platforms.length === 0) {
		throw new Error(`apps/${app.name} has no platform to register.`);
	}
	return [
		"configure",
		"--yes",
		`--project=${project}`,
		`--platforms=${platforms.join(",")}`,
		...(app.android ? [`--android-package-name=${ids.android}`] : []),
		...(app.ios ? [`--ios-bundle-id=${ids.ios}`] : []),
		...(app.macos ? [`--macos-bundle-id=${ids.macos}`] : []),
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

/** Where Xcode reads the Google URL scheme from, for each Apple platform the app has. */
export const googleSchemeFiles = (app, environment) =>
	["ios", "macos"]
		.filter((platform) => app[platform])
		.map((platform) => `${platform}/Flutter/Firebase${environment === "production" ? ".production" : ""}.xcconfig`);

/** The build setting `Info.plist` uses as its URL scheme, or nothing while Google sign-in is off in the project. */
export const googleScheme = (dartOptions) => {
	const id = dartOptions.match(IOS_CLIENT_ID)?.groups.id;
	return id && `// Written by firebase-setup.\nGOOGLE_REVERSED_CLIENT_ID = com.googleusercontent.apps.${id}\n`;
};

/** The web client id in the text of `google-services.json`, which Android needs for Google sign-in. */
export const webClientId = (googleServices) =>
	JSON.parse(googleServices)
		.client.flatMap((client) => client.oauth_client ?? [])
		.find((client) => client.client_type === WEB_CLIENT)?.client_id;

/** The entry point that starts the app with Firebase sign-in and the local options instead of the committed ones. */
export const localEntry = ({ environment, packageName, serverClientId }) => {
	// Built from paths: the package build reads a line that starts with `import` as an import of this file.
	const imports = [
		"core/auth/sign_in/firebase.dart';",
		"core/auth/sign_in/firebase_access.dart';",
		`${localFiles(environment).options.slice("lib/".length)}';`,
		"main.dart' as app;",
	];
	return [
		"// Written by firebase-setup and ignored by git: it starts the app on your own Firebase project.",
		...imports.map((path) => `import 'package:${packageName}/${path}`),
		"",
		"Future<void> main() {",
		"  firebaseOptionsOverride = DefaultFirebaseOptions.currentPlatform;",
		...(serverClientId ? [`  googleServerClientIdOverride =\n      '${serverClientId}';`] : []),
		"  return app.start(createSignInMethod);",
		"}",
		"",
	].join("\n");
};

/**
 * Lets Google and Apple popups open from `localhost`, which a new Firebase project refuses. Returns `added`, `present`, or why it
 * could not. The token goes only into the request header.
 */
export const authorizeLocalhost = async ({ project, request = fetch, token }) => {
	const url = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`;
	const headers = {
		Authorization: `Bearer ${token}`,
		"Content-Type": "application/json",
		// A person's own login needs a project to count the call against.
		"x-goog-user-project": project,
	};
	const read = await request(url, { headers });
	if (!read.ok) {
		return `Google answered ${read.status}`;
	}
	const { authorizedDomains } = await read.json();
	// The write replaces the whole list, so an answer without one must not lead to a write.
	if (!Array.isArray(authorizedDomains)) {
		return "Google sent no list of domains";
	}
	if (authorizedDomains.includes("localhost")) {
		return "present";
	}
	const write = await request(`${url}?updateMask=authorizedDomains`, {
		body: JSON.stringify({ authorizedDomains: [...authorizedDomains, "localhost"] }),
		headers,
		method: "PATCH",
	});
	return write.ok ? "added" : `Google answered ${write.status}`;
};

/** What no command can do, as lines to print. */
export const manualSteps = ({ app, authDeployed, environment, localhostAuthorized, project }) => {
	const providers = `https://console.firebase.google.com/project/${project}/authentication/providers`;
	return [
		...(authDeployed
			? []
			: [`Email and Google sign-in: run this again with --support-email <address>, or turn them on at ${providers}`]),
		...(app.web && environment !== "production" && !localhostAuthorized
			? [
					`Popups from localhost: add localhost under Authorized domains at https://console.firebase.google.com/project/${project}/authentication/settings`,
				]
			: []),
		`Apple: turn on the Apple provider at ${providers}`,
		...(app.web
			? [
					`Apple on the web: in the Apple developer account make a Services ID with the return URL https://${project}.firebaseapp.com/__/auth/handler and a Sign in with Apple key, then enter both in the Apple provider`,
				]
			: []),
		...(app.android ? ["Google on Android, release builds: add the SHA-1 of your release key to the Android app"] : []),
	];
};
