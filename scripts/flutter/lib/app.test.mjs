import assert from "node:assert/strict";
import { test } from "node:test";
import { crashlyticsUpload, dependsOnCrashlytics } from "./app.mjs";

const NO_DEPENDENCY = /does not depend on firebase_crashlytics/u;
const NO_CONFIG_FILE = /google-services\.json/u;

test("a pubspec lists firebase_crashlytics only as a dependency line", () => {
	assert.equal(dependsOnCrashlytics("dependencies:\n  firebase_core: ^5.3.0\n  firebase_crashlytics: ^6.2.0\n"), true);
	assert.equal(dependsOnCrashlytics("dependencies:\n  firebase_core: ^5.3.0\n"), false);
	assert.equal(dependsOnCrashlytics("dependencies:\n  # firebase_crashlytics: ^6.2.0\n"), false);
});

test("the Crashlytics upload runs only when the app depends on it and has the Android config file", () => {
	assert.deepEqual(crashlyticsUpload({ crashlytics: true, firebase: "/app/android/app/google-services.json" }), {
		reason: undefined,
		upload: true,
	});
});

test("the upload is skipped, with the reason, when the app has no Crashlytics dependency", () => {
	const plan = crashlyticsUpload({ crashlytics: false, firebase: "/app/android/app/google-services.json" });

	assert.equal(plan.upload, false);
	assert.match(plan.reason, NO_DEPENDENCY);
});

test("a google-services.json alone does not start the upload", () => {
	const plan = crashlyticsUpload({ crashlytics: false, firebase: "/app/android/app/google-services.json" });

	assert.equal(plan.upload, false);
});

test("the upload is skipped, with the reason, when the Android config file is missing", () => {
	const plan = crashlyticsUpload({ crashlytics: true, firebase: undefined });

	assert.equal(plan.upload, false);
	assert.match(plan.reason, NO_CONFIG_FILE);
});
