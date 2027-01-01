import assert from "node:assert/strict";
import { test } from "node:test";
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
	manualSteps,
	parseFirebaseArgs,
	webClientId,
} from "./firebase.mjs";

const NEEDS_PROJECT = /--project needs/u;
const EMULATOR_PROJECT = /emulator project/u;
const NEEDS_EMAIL = /--support-email needs/u;
const UNKNOWN_OPTION = /Unknown option --suport-email/u;
const WRONG_ENVIRONMENT = /--environment is development or production/u;
const NO_PLATFORM = /no platform/u;
const NO_SHA1 = /no SHA1 line/u;
const NO_ANDROID_APP = /no Android app com\.acme\.app/u;
const APPLE_WEB = /Services ID/u;
const LOCALHOST_STEP = /add localhost under Authorized domains/u;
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
		environment: undefined,
		project: "acme-1234",
		supportEmail: "a@b.co",
	});
	assert.deepEqual(parseFirebaseArgs(["--project=acme-1234", "--environment=production"]), {
		app: undefined,
		environment: "production",
		project: "acme-1234",
		supportEmail: undefined,
	});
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

test("an app with flavors registers its development ids unless production is asked for", () => {
	const flavored = {
		android: { applicationId: "com.acme.app", developmentId: "com.acme.app.dev" },
		flavor: "development",
		ios: { bundleId: "com.acme.ios", developmentBundleId: "com.acme.ios.dev" },
		name: "acme",
	};
	assert.deepEqual(flutterfireArgs({ app: flavored, project: "acme-1234" }).slice(4), [
		"--android-package-name=com.acme.app.dev",
		"--ios-bundle-id=com.acme.ios.dev",
	]);
	assert.deepEqual(flutterfireArgs({ app: flavored, environment: "production", project: "acme-1234" }).slice(4), [
		"--android-package-name=com.acme.app",
		"--ios-bundle-id=com.acme.ios",
	]);
});

test("production keeps its Firebase values in files of its own", () => {
	const entry = localEntry({ environment: "production", packageName: "acme_mobile" });

	assert.ok(entry.includes("firebase_options.production.local.dart"));
	assert.deepEqual(googleSchemeFiles(APP, "production"), [
		"ios/Flutter/Firebase.production.xcconfig",
		"macos/Flutter/Firebase.production.xcconfig",
	]);
	assert.throws(() => parseFirebaseArgs(["--project=acme-1234", "--environment=staging"]), WRONG_ENVIRONMENT);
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
	const entry = localEntry({ packageName: "acme_mobile", serverClientId: "web-id" });
	assert.ok(entry.includes("import 'package:acme_mobile/firebase_options.local.dart';"));
	assert.ok(entry.indexOf("firebaseOptionsOverride = ") < entry.indexOf("return app.start(createSignInMethod)"));
	assert.ok(entry.includes("'web-id'"));
	assert.ok(!localEntry({ packageName: "acme_mobile" }).includes("googleServerClientIdOverride"));
});

test("the Google URL scheme is the reversed iOS client id, for each Apple platform", () => {
	const scheme = googleScheme("iosClientId:\n        '12-ab.apps.googleusercontent.com',");
	assert.ok(scheme.endsWith("\nGOOGLE_REVERSED_CLIENT_ID = com.googleusercontent.apps.12-ab\n"));
	assert.equal(googleScheme("androidClientId: '12-ab.apps.googleusercontent.com',"), undefined);
	assert.deepEqual(googleSchemeFiles(APP), ["ios/Flutter/Firebase.xcconfig", "macos/Flutter/Firebase.xcconfig"]);
	assert.deepEqual(googleSchemeFiles({ macos: {} }), ["macos/Flutter/Firebase.xcconfig"]);
});

test("the web client id comes from the web entry of google-services.json", () => {
	const services = (clients) => JSON.stringify({ client: [{}, { oauth_client: clients }] });
	const android = { client_id: "android", client_type: 1 };
	assert.equal(webClientId(services([android, { client_id: "web", client_type: 3 }])), "web");
	assert.equal(webClientId(services([android])), undefined);
});

/** Google's side of the settings call: the domains it holds, and the requests it got. */
const settings = ({ domains, readStatus = 200, writeStatus = 200 }) => {
	const calls = [];
	const request = (url, options) => {
		calls.push({ url, ...options });
		const status = options.method === "PATCH" ? writeStatus : readStatus;
		return Promise.resolve({ json: () => Promise.resolve({ authorizedDomains: domains }), ok: status === 200, status });
	};
	return { calls, run: () => authorizeLocalhost({ project: "acme-1234", request, token: "t" }) };
};

test("localhost joins the authorized domains and the others stay", async () => {
	const google = settings({ domains: ["acme.example", "acme-1234.web.app"] });

	assert.equal(await google.run(), "added");

	const [read, write] = google.calls;
	assert.equal(read.method, undefined);
	assert.equal(read.headers["x-goog-user-project"], "acme-1234");
	assert.equal(write.method, "PATCH");
	assert.ok(write.url.endsWith("/projects/acme-1234/config?updateMask=authorizedDomains"));
	assert.deepEqual(JSON.parse(write.body), { authorizedDomains: ["acme.example", "acme-1234.web.app", "localhost"] });
});

test("nothing is written when localhost is there, or when the list could not be read", async () => {
	const cases = [
		[{ domains: ["localhost"] }, "present"],
		[{ domains: undefined }, "Google sent no list of domains"],
		[{ domains: [], readStatus: 403 }, "Google answered 403"],
	];
	for (const [state, answer] of cases) {
		const google = settings(state);
		// biome-ignore lint/performance/noAwaitInLoops: each case checks its own calls
		assert.equal(await google.run(), answer);
		assert.equal(google.calls.length, 1);
	}
	assert.equal(await settings({ domains: [], writeStatus: 403 }).run(), "Google answered 403");
});

test("the localhost step is printed only for a web app that still needs it", () => {
	const lines = (app, localhostAuthorized) =>
		manualSteps({ app, authDeployed: true, localhostAuthorized, project: "acme-1234" }).join("\n");
	assert.match(lines(APP, false), LOCALHOST_STEP);
	assert.doesNotMatch(lines(APP, true), LOCALHOST_STEP);
	assert.doesNotMatch(lines({ ios: APP.ios }, false), LOCALHOST_STEP);
});

test("the manual steps follow the platforms and say when sign-in was not deployed", () => {
	const all = manualSteps({ app: APP, authDeployed: false, project: "acme-1234" }).join("\n");
	assert.match(all, SUPPORT_EMAIL);
	assert.match(all, APPLE_WEB);
	const iosOnly = manualSteps({ app: { ios: APP.ios }, authDeployed: true, project: "acme-1234" }).join("\n");
	assert.doesNotMatch(iosOnly, SUPPORT_EMAIL);
	assert.doesNotMatch(iosOnly, APPLE_WEB);
	const androidOnly = manualSteps({ app: { android: APP.android }, authDeployed: true, project: "acme-1234" }).join("\n");
	assert.doesNotMatch(androidOnly, APPLE_WEB);
});
