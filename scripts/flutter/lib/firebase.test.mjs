import assert from "node:assert/strict";
import { test } from "node:test";
import {
	androidAppId,
	authConfig,
	debugSha1,
	flutterfireArgs,
	hasSha,
	isDemoOptions,
	localEntry,
	manualSteps,
	parseFirebaseArgs,
} from "./firebase.mjs";

const NEEDS_PROJECT = /--project needs/u;
const EMULATOR_PROJECT = /emulator project/u;
const NEEDS_EMAIL = /--support-email needs/u;
const UNKNOWN_OPTION = /Unknown option --suport-email/u;
const NO_PLATFORM = /no platform/u;
const NO_SHA1 = /no SHA1 line/u;
const NO_ANDROID_APP = /no Android app com\.acme\.app/u;
const APPLE_WEB = /Services ID/u;
const SUPPORT_EMAIL = /--support-email/u;

const SHA1 = "0123456789abcdef0123456789abcdef01234567";
const SHA1_COLONS = SHA1.toUpperCase().match(/../gu).join(":");
const APP = {
	android: { applicationId: "com.acme.app" },
	ios: { bundleId: "com.acme.ios" },
	macos: { bundleId: "com.acme.mac" },
	name: "acme",
	web: {},
};

test("the project, the app and the address are read from both flag styles", () => {
	assert.deepEqual(parseFirebaseArgs(["acme", "--project", "acme-1234", "--support-email=a@b.co", "--dry-run"]), {
		app: "acme",
		project: "acme-1234",
		supportEmail: "a@b.co",
	});
	assert.deepEqual(parseFirebaseArgs(["--project=acme-1234"]), { app: undefined, project: "acme-1234", supportEmail: undefined });
});

test("a missing or wrong value stops before anything runs", () => {
	assert.throws(() => parseFirebaseArgs(["acme"]), NEEDS_PROJECT);
	assert.throws(() => parseFirebaseArgs(["--project"]), NEEDS_PROJECT);
	assert.throws(() => parseFirebaseArgs(["--project", "demo-acme"]), EMULATOR_PROJECT);
	assert.throws(() => parseFirebaseArgs(["--project", "acme-1234", "--support-email"]), NEEDS_EMAIL);
	assert.throws(() => parseFirebaseArgs(["--project", "acme-1234", "--support-email", "nobody"]), NEEDS_EMAIL);
	assert.throws(() => parseFirebaseArgs(["--project", "acme-1234", "--suport-email", "a@b.co"]), UNKNOWN_OPTION);
});

test("flutterfire gets every platform the app has, each with its own id", () => {
	assert.deepEqual(flutterfireArgs({ app: APP, project: "acme-1234" }), [
		"configure",
		"--yes",
		"--project=acme-1234",
		"--platforms=android,ios,macos,web",
		"--android-package-name=com.acme.app",
		"--ios-bundle-id=com.acme.ios",
		"--macos-bundle-id=com.acme.mac",
	]);
	assert.deepEqual(flutterfireArgs({ app: { name: "acme", web: {} }, project: "acme-1234" }).slice(3), ["--platforms=web"]);
	assert.throws(() => flutterfireArgs({ app: { name: "acme" }, project: "acme-1234" }), NO_PLATFORM);
});

test("only the demo options file is replaced as a whole", () => {
	assert.equal(isDemoOptions("    projectId: 'demo-acme',"), true);
	assert.equal(isDemoOptions("    projectId: 'acme-1234',"), false);
});

test("the debug SHA-1 is read from keytool and compared without colons or case", () => {
	const output = `Certificate fingerprints:\n\t SHA1: ${SHA1_COLONS}\n\t SHA256: AA:BB\n`;
	assert.equal(debugSha1(output), SHA1);
	assert.throws(() => debugSha1("keytool error"), NO_SHA1);
	assert.equal(hasSha([{ shaHash: SHA1_COLONS }], SHA1), true);
	assert.equal(hasSha([{ shaHash: "ff" }], SHA1), false);
});

test("the Android app is found by its package name only", () => {
	const apps = [
		{ appId: "other", packageName: "com.other", platform: "ANDROID" },
		{ appId: "mine", packageName: "com.acme.app", platform: "ANDROID" },
	];
	assert.equal(androidAppId(apps, "com.acme.app"), "mine");
	assert.throws(() => androidAppId(apps.slice(0, 1), "com.acme.app"), NO_ANDROID_APP);
});

test("the deploy turns on email and Google and nothing else", () => {
	assert.deepEqual(authConfig({ displayName: "Acme", supportEmail: "a@b.co" }), {
		auth: { providers: { emailPassword: true, googleSignIn: { oAuthBrandDisplayName: "Acme", supportEmail: "a@b.co" } } },
	});
});

test("the local entry point sets the real options before the app starts", () => {
	const entry = localEntry("acme_mobile");
	assert.ok(entry.includes("import 'package:acme_mobile/firebase_options.local.dart';"));
	assert.ok(entry.indexOf("firebaseOptionsOverride = ") < entry.indexOf("return app.main()"));
});

test("the manual steps follow the platforms and say when sign-in was not deployed", () => {
	const all = manualSteps({ app: APP, authDeployed: false, project: "acme-1234" }).join("\n");
	assert.match(all, SUPPORT_EMAIL);
	assert.match(all, APPLE_WEB);
	const iosOnly = manualSteps({ app: { ios: APP.ios }, authDeployed: true, project: "acme-1234" }).join("\n");
	assert.doesNotMatch(iosOnly, SUPPORT_EMAIL);
	assert.doesNotMatch(iosOnly, APPLE_WEB);
});
