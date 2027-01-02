#!/usr/bin/env node

/**
 * Prove that `init-project` gives a working project for each sign-in: `better-auth` makes the web product and `firebase` the app
 * product. It copies this checkout to a temporary folder, publishes its
 * packages to a registry on this machine, run init-project there, then verify, test, lint the docs and check that nothing of
 * the other identity and no source of a published package is left. The web product (Better Auth) must also name no Flutter
 * and have current token outputs. With `--no-sign-in` it must also name no sign-in or workspaces. The app product must keep
 * its Flutter app and site with the ids of `--org-id`, pass `flutter analyze` and build its site; its tests run with the Auth
 * emulator, and the Flutter web app is built and browser-tested.
 *
 * Needs pnpm, for Firebase Flutter, and for the Firebase browser test Docker (or `--no-infra` with MongoDB and Redis already up) and
 * chromedriver. `--no-browser` and `--browser-only` are the two halves of the app product's run, which CI runs as two jobs to
 * stay inside their time limit. It belongs to the stack: init-project removes it.
 *
 * Used by: `.github/workflows/identity.yml`, `release-check.mjs`, and you before changing what an identity keeps.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { startLocalPackages } from "../lib/local-packages.mjs";
import { IDENTITIES } from "../project/lib/identity.mjs";
import { publishedPackages } from "../project/lib/packages.mjs";
import { flutterReferences } from "../project/lib/product.mjs";
import { signInReferences } from "../project/lib/sign-in.mjs";
import { WORKSPACE_NAMES, workspacesLeft } from "../project/lib/workspace-name.mjs";
import { cleanEnv } from "../release/release-check-lib.mjs";

const HELP = {
	description: "Generate a project for one identity in a temporary folder and check it.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "better-auth or firebase (required).", flag: "--identity <i>" },
		{ description: "Generate without the todo example.", flag: "--drop-example" },
		{ description: "Pass the name to init-project, and check that no workspace is left.", flag: "--workspace-name <w>" },
		{ description: "Generate without sign-in and workspaces, and check that neither is left.", flag: "--no-sign-in" },
		{ description: "App product: pass --allow-guests to init-project.", flag: "--allow-guests" },
		{ description: "App product: leave out the browser test, which needs MongoDB, Redis and chromedriver.", flag: "--no-browser" },
		{ description: "App product: make the project and run only its browser test.", flag: "--browser-only" },
		{ description: "Do not start MongoDB and Redis; they are already up.", flag: "--no-infra" },
		{ description: "Keep the temporary folder, for looking into a failure.", flag: "--keep" },
		{ description: "First run the tests as a new user: no .env, no emulator, a clean environment.", flag: "--new-user" },
		{ description: "Make the project in this folder and leave it there.", flag: "--temporary <dir>" },
	],
	usage:
		"node scripts/checks/check-identity.mjs --identity <better-auth|firebase> [--drop-example] [--workspace-name <w>] [--no-sign-in]",
};
const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}
const identity = args[args.indexOf("--identity") + 1];
if (!(args.includes("--identity") && IDENTITIES.includes(identity))) {
	console.error(HELP.usage);
	process.exit(1);
}
const dropExample = args.includes("--drop-example");
const allowGuests = args.includes("--allow-guests");
const firebase = identity === "firebase";
const browserOnly = args.includes("--browser-only");
if (browserOnly && (!firebase || args.includes("--no-browser"))) {
	console.error("--browser-only is the app product's browser test: pass --identity firebase and no --no-browser.");
	process.exit(1);
}
const signIn = !args.includes("--no-sign-in");
const workspaceName = args.includes("--workspace-name") ? args[args.indexOf("--workspace-name") + 1] : WORKSPACE_NAMES[0];
if (!WORKSPACE_NAMES.includes(workspaceName)) {
	console.error(HELP.usage);
	process.exit(1);
}

const stack = resolve(import.meta.dirname, "..", "..");
const given = args.includes("--temporary") ? resolve(args[args.indexOf("--temporary") + 1]) : undefined;
const temporary = given ?? mkdtempSync(join(tmpdir(), "identity-"));
const project = join(temporary, "acme-app");
// The daemon and the hooks would outlive the folder.
// The compose project of the browser test: its `down --volumes` must never reach the one of the checkout you work in.
const baseEnv = { COMPOSE_PROJECT_NAME: "identity-check", ...process.env, LEFTHOOK: "0", NX_DAEMON: "false" };
// `release-check.mjs` publishes the packages once for all its runs, and passes the registry's npm settings in the environment.
const registry = process.env.STACK_LOCAL_REGISTRY
	? { env: baseEnv, stop: () => undefined }
	: await startLocalPackages({ dir: temporary, env: baseEnv, stack });
const { env } = registry;
// Also when a step throws: the registry must not outlive the run.
process.on("exit", registry.stop);

const results = [];
const run = (label, command, commandArgs, runEnv = env) => {
	console.log(`\n==> ${label}`);
	const passed = spawnSync(command, commandArgs, { cwd: project, env: runEnv, stdio: "inherit" }).status === 0;
	results.push({ label, passed });
	return passed;
};
const withEmulator = (label, command) =>
	firebase
		? run(label, "pnpm", [
				"dlx",
				"firebase-tools@16.0.1",
				"emulators:exec",
				"--only",
				"auth",
				"--project",
				"demo-acme-app",
				"--config",
				"LOCAL_INFRA/firebase.json",
				command,
			])
		: run(label, "sh", ["-c", command]);

// The working tree, so a change can be checked before it is committed.
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
	cwd: stack,
	encoding: "utf8",
})
	.split("\0")
	.filter((file) => file && existsSync(join(stack, file)) && !lstatSync(join(stack, file)).isDirectory());
for (const file of files) {
	mkdirSync(dirname(join(project, file)), { recursive: true });
	cpSync(join(stack, file), join(project, file), { recursive: true, verbatimSymlinks: true });
}

/** What must not be left, as [where to look, pattern]. */
const FORBIDDEN = {
	"better-auth": [["", /firebase-admin|better-auth-firebase-auth|\bfirebase_auth\b/u]],
	firebase: [
		["services/iam-service", /@better-auth\/passkey|nodemailer|smtp/iu],
		["apps/acme-app-mobile", /better_auth|BetterAuthSignIn/u],
	],
};
const SOURCE = /\.(?:dart|json|ts|tsx|yaml)$/u;
const SKIP = new Set([".git", ".nx", ".dart_tool", ".trail", "build", "coverage", "dist", "node_modules", "out-tsc"]);
const sources = (dir) =>
	readdirSync(join(project, dir), { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			return SKIP.has(entry.name) ? [] : sources(path);
		}
		return SOURCE.test(entry.name) || entry.name === "pubspec.lock" ? [path] : [];
	});
const leftovers = () => {
	const found = FORBIDDEN[identity].flatMap(([dir, pattern]) =>
		sources(dir).filter((file) => pattern.test(readFileSync(join(project, file), "utf8")))
	);
	if (firebase) {
		found.push(...["apps/todo-ui", "apps/acme-app-web-app"].filter((path) => existsSync(join(project, path))));
	}
	for (const path of found) {
		console.error(`Left over from the other identity: ${path}`);
	}
	results.push({ label: "nothing left of the other identity", passed: found.length === 0 });
};

/** Files that run or deploy something, which must not name a project this one does not have. */
const RUNNERS = [
	".claude/launch.json",
	".github/workflows/ci.yml",
	".github/workflows/deploy-cloud-run.yml",
	".vscode/launch.json",
	"apps/acme-app-mobile/brand-assets.config.json",
];
const PROJECTS = [
	["apps/docs", /apps\/docs|docs:dev/u],
	["apps/todo-ui", /todo-ui|acme-app-web-app/u],
	["apps/todo-mobile", /todo-mobile|acme-app-mobile/u],
	["apps/todo-site", /todo-site|acme-app-site/u],
	["services/iam-service", /iam-service/u],
	["services/todo-service", /todo-service/u],
];
const RENAMED = {
	"apps/todo-mobile": "apps/acme-app-mobile",
	"apps/todo-site": "apps/acme-app-site",
	"apps/todo-ui": "apps/acme-app-web-app",
};
const deadReferences = () => {
	const gone = PROJECTS.filter(([dir]) => ![dir, RENAMED[dir] ?? dir].some((path) => existsSync(join(project, path))));
	const found = RUNNERS.filter((file) => existsSync(join(project, file))).flatMap((file) => {
		const text = readFileSync(join(project, file), "utf8");
		return gone.filter(([, pattern]) => pattern.test(text)).map(([dir]) => `${file} still names ${dir}`);
	});
	// The default of `_verify.yml` is the todo web app, so without it the caller has to say otherwise.
	const ci = readFileSync(join(project, ".github/workflows/ci.yml"), "utf8");
	if (gone.some(([dir]) => dir === "apps/todo-ui") && !ci.includes('e2e-project: ""')) {
		found.push("ci.yml leaves the e2e job on the todo web app");
	}
	// The web app stays without the example too.
	if (!(firebase || existsSync(join(project, RENAMED["apps/todo-ui"])))) {
		found.push("the web app is gone");
	}
	for (const problem of found) {
		console.error(`Dead reference: ${problem}`);
	}
	results.push({ label: "nothing runs a project that is gone", passed: found.length === 0 });
};

const noFlutter = () => {
	const kept = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		cwd: project,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(project, file)) && lstatSync(join(project, file)).isFile());
	const found = flutterReferences({ files: kept, root: project });
	for (const hit of found) {
		console.error(`Flutter reference left: ${hit}`);
	}
	results.push({ label: "no Flutter reference left", passed: found.length === 0 });
};

const noWorkspaces = () => {
	const kept = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		cwd: project,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(project, file)) && lstatSync(join(project, file)).isFile());
	const found = workspacesLeft({ files: kept, root: project });
	for (const file of found) {
		console.error(`Still says workspace: ${file}`);
	}
	results.push({ label: `workspaces are called ${workspaceName} everywhere`, passed: found.length === 0 });
};

const noSignIn = () => {
	const kept = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		cwd: project,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(project, file)) && lstatSync(join(project, file)).isFile());
	const found = signInReferences({ files: kept, root: project });
	for (const hit of found) {
		console.error(`Sign-in or workspaces left: ${hit}`);
	}
	results.push({ label: "no sign-in or workspaces left", passed: found.length === 0 });
};

const mobile = "acme-app-mobile";
const initialised = run("init-project", "node", [
	"scripts/project/init-project.mjs",
	"--yes",
	"--slug",
	"acme-app",
	"--org-id",
	"com.acme",
	...(firebase ? ["--product", "app", ...(allowGuests ? ["--allow-guests"] : [])] : ["--identity", identity]),
	...(dropExample ? ["--drop-example"] : []),
	...(signIn ? ["--workspace-name", workspaceName] : ["--no-sign-in"]),
]);
/** The app product's two apps, its ids and its guest setting. */
const appProduct = () => {
	const read = (file) => (existsSync(join(project, file)) ? readFileSync(join(project, file), "utf8") : "");
	const app = "apps/acme-app-mobile";
	const gradle = read(`${app}/android/app/build.gradle.kts`);
	const checks = [
		["the site is kept", existsSync(join(project, "apps/acme-app-site"))],
		["the app id comes from --org-id", gradle.includes('applicationId = "com.acme.acme_app_mobile"')],
		["the development build adds .dev", gradle.includes('".dev"')],
		["guests as answered", read(`${app}/lib/core/config/guest_config.dart`).includes(`const allowGuests = ${allowGuests};`)],
	];
	for (const [label, passed] of checks) {
		results.push({ label, passed });
	}
};
const published = () => {
	const left = publishedPackages(stack).filter(({ dir }) => existsSync(join(project, dir, "package.json")));
	for (const { dir } of left) {
		console.error(`Source of a published package is left: ${dir}`);
	}
	results.push({ label: "published packages come from the registry", passed: left.length === 0 });
};
/** Everything but the browser test. */
const checkProject = () => {
	published();
	leftovers();
	deadReferences();
	if (firebase) {
		appProduct();
	} else {
		noFlutter();
	}
	if (workspaceName !== WORKSPACE_NAMES[0]) {
		noWorkspaces();
	}
	if (!signIn) {
		noSignIn();
	}
	// Its list takes a service out of the compose file, so the file is parsed too.
	if (!signIn) {
		run("compose file", "docker", ["compose", "-f", "LOCAL_INFRA/docker-compose.yml", "config", "--quiet"]);
	}
	run("verify", "pnpm", ["verify"]);
	if (!firebase) {
		run("token outputs", "pnpm", ["nx", "run-many", "-t", "generate-check"]);
	}
	withEmulator("test", "pnpm nx run-many -t test");
	run("docs-lint", "pnpm", ["exec", "stack-scripts", "docs-lint"]);
	if (firebase) {
		run("flutter analyze", "pnpm", ["nx", "run", `${mobile}:analyze`]);
		// Through the shared command, as the site's deploy and e2e targets call it.
		run("site deploy files", "pnpm", ["nx", "run", "acme-app-site:prepare-deploy"]);
		run("build-web", "pnpm", ["nx", "run", `${mobile}:build-web`]);
		run("generated code", "pnpm", ["nx", "run", `${mobile}:codegen-check`]);
	}
};
if (initialised) {
	// Before anything else builds or configures the project, as someone who just made it would.
	if (args.includes("--new-user")) {
		run("test as a new user", "pnpm", ["nx", "run-many", "-t", "test", "--skip-nx-cache"], cleanEnv(env));
	}
	if (!browserOnly) {
		checkProject();
	}
	if (firebase && !args.includes("--no-browser")) {
		const infra = ["compose", "-f", "LOCAL_INFRA/docker-compose.yml"];
		const startsInfra = !args.includes("--no-infra");
		cpSync(join(project, ".env.example"), join(project, ".env"));
		// A throwaway secret for this run: the example value is refused nowhere but in production.
		if (!startsInfra || run("infra up", "docker", [...infra, "up", "-d", "--wait", "mongodb", "redis"])) {
			withEmulator("browser test", `pnpm exec stack-scripts flutter-e2e-web ${mobile}`);
		}
		if (startsInfra) {
			run("infra down", "docker", [...infra, "down", "--volumes"]);
		}
	}
}

console.log(
	`\n${identity}${dropExample ? " --drop-example" : ""} ${signIn ? `--workspace-name ${workspaceName}` : "--no-sign-in"}`
);
for (const { label, passed } of results) {
	console.log(`  ${passed ? "ok    " : "FAILED"} ${label}`);
}
if (given || args.includes("--keep")) {
	console.log(`Kept: ${project}`);
} else {
	try {
		rmSync(temporary, { force: true, recursive: true });
	} catch (error) {
		// On Linux the containers leave files owned by another user in the project; that says nothing about the project.
		console.warn(`Could not delete ${temporary}: ${error.message}`);
	}
}
process.exit(results.every(({ passed }) => passed) ? 0 : 1);
