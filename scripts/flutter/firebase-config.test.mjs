import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const APP = "apps/todo-mobile";
const REAL_FILES = [
	"android/app/google-services.json",
	"firebase.json",
	"ios/Flutter/Firebase.xcconfig",
	"ios/Runner/GoogleService-Info.plist",
	"lib/firebase_options.local.dart",
	"lib/main.local.dart",
	"macos/Flutter/Firebase.xcconfig",
	"macos/Runner/GoogleService-Info.plist",
];
const PROJECT_IDS = /projectId: '(?<id>[^']*)'/gu;
const API_KEYS = /apiKey: '(?<key>[^']*)'/gu;
const git = (...args) => execFileSync("git", args, { cwd: REPO, encoding: "utf8" });

// This repository is public. Pre-push runs this when a Firebase options file is pushed, and CI runs it on every pull request.
test("the committed Firebase options name only the demo project", () => {
	const options = readFileSync(join(REPO, APP, "lib/firebase_options.dart"), "utf8");
	const ids = [...options.matchAll(PROJECT_IDS)].map((match) => match.groups.id);
	const keys = [...options.matchAll(API_KEYS)].map((match) => match.groups.key);

	assert.ok(ids.length > 0 && keys.length === ids.length);
	assert.deepEqual([...new Set(ids)], ["demo-gentlemans-stack"]);
	assert.ok(keys.every((key) => key.startsWith("AIzaSyDemoOn")));
});

test("git ignores every file that holds a real project's values, and tracks none", () => {
	const paths = REAL_FILES.map((file) => `${APP}/${file}`);
	for (const path of paths) {
		assert.equal(spawnSync("git", ["check-ignore", "-q", "--no-index", path], { cwd: REPO }).status, 0, path);
	}
	assert.equal(git("ls-files", "--", ...paths), "");
});

test("the dry run runs nothing, keeps the values local and hides the address behind a temporary file", () => {
	const { status, stderr, stdout } = spawnSync(
		"node",
		["scripts/flutter/firebase-setup.mjs", "todo-mobile", "--project", "acme-1234", "--support-email", "a@b.co", "--dry-run"],
		{ cwd: REPO, encoding: "utf8" }
	);

	assert.equal(status, 0, stderr);
	assert.ok(stdout.includes("<copy of the app> && flutterfire configure --yes --project=acme-1234"));
	assert.ok(stdout.includes("firebase apps:android:sha:create"));
	assert.ok(stdout.includes("firebase deploy --only auth --project acme-1234 --config <temporary firebase.json>"));
	assert.ok(stdout.includes("[dry-run] add localhost to the authorized domains of acme-1234"));
	assert.ok(!stdout.includes("a@b.co"));
});
