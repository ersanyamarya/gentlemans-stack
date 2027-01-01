import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const APP = "apps/todo-mobile";
const STACK_ID = /com[./]sanyamarya|gentlemansstack|TJ9472LXN3/iu;
// The real ones. `lib/firebase_options.dart` is the committed demo file.
const FIREBASE_FILES = ["android/app/google-services.json", "ios/Runner/GoogleService-Info.plist", "lib/main.local.dart"];

/** A project from this repository's files. `--skip-install` leaves out the rename generator, which has its own spec. */
const project = () => {
	const root = join(mkdtempSync(join(tmpdir(), "mobile-ids-")), "acme-app");
	const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		cwd: REPO,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(REPO, file)) && !lstatSync(join(REPO, file)).isDirectory());
	for (const file of files) {
		cpSync(join(REPO, file), join(root, file), { recursive: true, verbatimSymlinks: true });
	}
	const script = join(root, "scripts/project/init-project.mjs");
	const args = ["--yes", "--slug", "acme-app", "--org-id", "io.acme", "--product", "app", "--skip-install"];
	execFileSync("node", [script, ...args], { stdio: "pipe" });
	return root;
};

test("a new project's app has the project's own id and keeps its Firebase files out of git", () => {
	const root = project();
	try {
		const read = (file) => readFileSync(join(root, APP, file), "utf8");
		const named = readdirSync(join(root, APP), { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => join(entry.parentPath, entry.name))
			.filter((file) => STACK_ID.test(relative(root, file)) || STACK_ID.test(readFileSync(file, "latin1")))
			.map((file) => relative(root, file));

		assert.deepEqual(named, []);
		assert.ok(read("android/app/build.gradle.kts").includes('applicationId = "io.acme.acmeapp"'));
		assert.ok(read("ios/Runner.xcodeproj/project.pbxproj").includes("PRODUCT_BUNDLE_IDENTIFIER = io.acme.acmeapp;"));
		assert.ok(read("macos/Runner/Configs/AppInfo.xcconfig").includes("PRODUCT_BUNDLE_IDENTIFIER = io.acme.acmeapp\n"));
		assert.ok(existsSync(join(root, APP, "android/app/src/main/kotlin/io/acme/todo_mobile/MainActivity.kt")));
		assert.equal(JSON.parse(readFileSync(join(root, "gentlemans-stack.config.json"), "utf8")).orgId, "io.acme");
		const ignore = read(".gitignore").split("\n");
		assert.deepEqual(
			FIREBASE_FILES.filter((file) => !ignore.includes(`/${file}`)),
			[]
		);
		assert.ok(!ignore.includes("/lib/firebase_options.dart"));
	} finally {
		rmSync(dirname(root), { force: true, recursive: true });
	}
});
