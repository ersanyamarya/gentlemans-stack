/**
 * Connect a Flutter app to your Firebase project: register its platforms, add the Android debug SHA-1 and turn on email and
 * Google sign-in. Safe to run again: it finds what is already registered.
 *
 * An app with `development` and `production` flavors takes one project for each: `--environment development` (the default)
 * registers the `.dev` ids, and `--environment production` writes `lib/main.production.local.dart`,
 * `lib/firebase_options.production.local.dart` and `Flutter/Firebase.production.xcconfig`.
 *
 * With `--support-email` it deploys the sign-in providers from a temporary file outside the project, so the address is never
 * written into it. When the app's `.gitignore` lists `android/app/google-services.json`, the real values go only into
 * `lib/firebase_options.local.dart`, `lib/main.local.dart` and each `Flutter/Firebase.xcconfig` (the Google URL scheme). It must
 * list those too, and no other file changes. It lets
 * `localhost` open sign-in popups when `gcloud` is logged in. It prints the steps that stay manual. Needs `firebase login`, the `flutterfire` CLI and, for Android, `keytool`.
 *
 * Used by: the `firebase-setup` target of a Flutter app with Firebase sign-in.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { APP_ARGUMENT, resolveApp } from "./lib/app.mjs";
import { DRY_RUN, run, step } from "./lib/devices.mjs";
import {
	androidAppId,
	authConfig,
	authorizeLocalhost,
	debugSha1,
	flutterfireArgs,
	googleScheme,
	googleSchemeFiles,
	hasSha,
	isDemoOptions,
	localEntry,
	localFiles,
	manualSteps,
	parseFirebaseArgs,
	platformIds,
	webClientId,
} from "./lib/firebase.mjs";

const HELP = {
	description:
		"Connect a Flutter app to a Firebase project: register its platforms, add the Android debug SHA-1 and turn on email and Google sign-in. Safe to run again.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: APP_ARGUMENT, flag: "[app]" },
		{ description: "The Firebase project, which must exist.", flag: "--project <id>" },
		{
			description: "Which flavor's project: development (the default) or production. Only for an app with flavors.",
			flag: "--environment <name>",
		},
		{
			description: "Turn on email and Google sign-in, with this address on Google's consent screen. Left out: neither changes.",
			flag: "--support-email <email>",
		},
		{ description: "Print the commands without running them.", flag: "--dry-run" },
	],
	usage:
		"node scripts/flutter/firebase-setup.mjs [app] --project <id> [--environment <name>] [--support-email <email>] [--dry-run]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}
const { app: name, environment: givenEnvironment, project, supportEmail } = parseFirebaseArgs(args);
const app = resolveApp(name);
if (givenEnvironment && !app.flavor) {
	throw new Error(`apps/${app.name} has no flavors, so it takes no --environment.`);
}
const environment = givenEnvironment ?? app.flavor;
const production = environment === "production";
const files = localFiles(environment);
const PUBSPEC_NAME = /^name:\s*(?<name>\S+)/mu;
const packageName = readFileSync(join(app.root, "pubspec.yaml"), "utf8").match(PUBSPEC_NAME).groups.name;

const withTemporaryFolder = (use) => {
	const folder = mkdtempSync(join(tmpdir(), "firebase-setup-"));
	try {
		return use(folder);
	} finally {
		rmSync(folder, { force: true, recursive: true });
	}
};
const ignored = (file) => spawnSync("git", ["check-ignore", "-q", file], { cwd: app.root }).status === 0;
/** The result of a Firebase CLI command that only reads. */
const firebaseJson = (commandArgs) =>
	JSON.parse(
		execFileSync("firebase", [...commandArgs, "--project", project, "--json"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "inherit"],
		})
	).result;

/** Runs `flutterfire` in `folder`. The demo options file goes first and comes back when the run fails. */
const flutterfire = (folder, configureArgs) => {
	const options = join(folder, "lib/firebase_options.dart");
	const before = existsSync(options) ? readFileSync(options, "utf8") : undefined;
	const demo = before !== undefined && isDemoOptions(before);
	if (demo && !DRY_RUN) {
		rmSync(options);
	}
	try {
		run("flutterfire", configureArgs, folder);
	} catch (error) {
		if (demo) {
			writeFileSync(options, before);
		}
		throw error;
	}
};

const configure = flutterfireArgs({ app, environment, project });

/** `flutterfire` edits the native projects too, so it runs on a copy and only the Dart options come back. */
const configureLocally = () => {
	for (const file of [...Object.values(files), ...googleSchemeFiles(app, environment)]) {
		if (!ignored(file)) {
			throw new Error(`.gitignore lists google-services.json but not ${file}. Add it, or git would pick up the real values.`);
		}
	}
	step(`Registering ${app.name} in ${project}; the real values stay out of git...`);
	if (DRY_RUN) {
		run("flutterfire", configure, "<copy of the app>");
		return;
	}
	const serverClientId = withTemporaryFolder((folder) => {
		const sources = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
			cwd: app.root,
			encoding: "utf8",
		})
			.split("\0")
			.filter((file) => file && existsSync(join(app.root, file)) && lstatSync(join(app.root, file)).isFile());
		for (const file of sources) {
			mkdirSync(dirname(join(folder, file)), { recursive: true });
			cpSync(join(app.root, file), join(folder, file));
		}
		flutterfire(folder, configure);
		copyFileSync(join(folder, "lib/firebase_options.dart"), join(app.root, files.options));
		return app.android && webClientId(readFileSync(join(folder, "android/app/google-services.json"), "utf8"));
	});
	writeFileSync(join(app.root, files.entry), localEntry({ environment, packageName, serverClientId }));
	run("dart", ["format", ...Object.values(files)], app.root);
};

/** Google sign-in on iOS and macOS returns to the app through a URL scheme that holds the project's client id. */
const writeGoogleScheme = (optionsFile) => {
	const scheme = DRY_RUN ? undefined : googleScheme(readFileSync(join(app.root, optionsFile), "utf8"));
	if (scheme) {
		for (const file of googleSchemeFiles(app, environment)) {
			writeFileSync(join(app.root, file), scheme);
		}
	}
};

const addDebugSha = () => {
	const keystore = join(homedir(), ".android/debug.keystore");
	if (!(DRY_RUN || existsSync(keystore))) {
		step("No Android debug key yet, so no SHA-1 was added. Build the Android app once, then run this again.");
		return;
	}
	step("Adding the SHA-1 of the Android debug key...");
	if (DRY_RUN) {
		run("firebase", ["apps:android:sha:create", "<android app id>", "<debug SHA-1>", "--project", project]);
		return;
	}
	const sha1 = debugSha1(
		// The password of every Android debug key; it protects nothing.
		execFileSync("keytool", ["-list", "-v", "-keystore", keystore, "-alias", "androiddebugkey", "-storepass", "android"], {
			encoding: "utf8",
			env: { ...process.env, LC_ALL: "C" },
			stdio: ["ignore", "pipe", "ignore"],
		})
	);
	const appId = androidAppId(firebaseJson(["apps:list", "ANDROID"]), platformIds({ app, environment }).android);
	if (hasSha(firebaseJson(["apps:android:sha:list", appId]), sha1)) {
		step("Firebase already has it.");
		return;
	}
	run("firebase", ["apps:android:sha:create", appId, sha1, "--project", project]);
};

const deployAuth = () => {
	step("Turning on email and Google sign-in...");
	const deploy = (config) => ["deploy", "--only", "auth", "--project", project, "--config", config];
	if (DRY_RUN) {
		run("firebase", deploy("<temporary firebase.json>"));
		return;
	}
	withTemporaryFolder((folder) => {
		const config = join(folder, "firebase.json");
		writeFileSync(config, JSON.stringify(authConfig({ displayName: app.displayName ?? packageName, supportEmail })), {
			mode: 0o600,
		});
		run("firebase", deploy(config), folder);
	});
};

/**
 * Whether `localhost` may open sign-in popups. The Firebase CLI has no command for it, so this asks Google with the `gcloud` login.
 * Without one it changes nothing, and the console step is printed.
 */
const allowLocalhost = async () => {
	step("Allowing sign-in popups from localhost (with your gcloud login)...");
	if (DRY_RUN) {
		console.log(`[dry-run] add localhost to the authorized domains of ${project}`);
		return false;
	}
	const login = spawnSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
	const token = login.status === 0 ? login.stdout.trim() : "";
	const answer = token
		? await authorizeLocalhost({ project, token }).catch(() => "Google could not be reached")
		: "there is no gcloud login";
	if (answer === "added" || answer === "present") {
		step(answer === "added" ? "Added localhost." : "Firebase already allows it.");
		return true;
	}
	step(`Not changed: ${answer}. The console step is below.`);
	return false;
};

const local = ignored("android/app/google-services.json");
// Without ignored files there is one set of options, and production would overwrite development's.
if (production && !local) {
	throw new Error("--environment production needs .gitignore to list android/app/google-services.json and the production files.");
}
const register = () => {
	if (local) {
		configureLocally();
	} else {
		step(`Registering ${app.name} in ${project}...`);
		flutterfire(app.root, configure);
	}
	writeGoogleScheme(local ? files.options : "lib/firebase_options.dart");
};
register();
// Production builds are signed with the release key, whose SHA-1 is added by hand.
if (app.android && !production) {
	addDebugSha();
}
if (supportEmail) {
	deployAuth();
	// Firebase makes Google's client ids only when Google sign-in is turned on, so the options are read again.
	register();
}
const localhostAuthorized = app.web && !production ? await allowLocalhost() : false;

console.log("\nStill to do by hand:");
for (const line of manualSteps({ app, authDeployed: Boolean(supportEmail), environment, localhostAuthorized, project })) {
	console.log(`  - ${line}`);
}
if (local) {
	console.log(
		production
			? `\nBuild the production app on ${project} with -t ${files.entry} (the bundle target picks it).`
			: `\nStart the app on ${project}: flutter run -t ${files.entry}`
	);
}
