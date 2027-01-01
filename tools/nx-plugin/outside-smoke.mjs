// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// biome-ignore-all lint/suspicious/noConditionalExpect: a smoke script that runs on its own, not a test file
/**
 * Prove the generators work outside the stack: make an empty pnpm and Nx workspace under the scope `@acme`, install
 * every publishable package from a tarball of its `dist-npm/`, run the generators, then install, type-check, test, build and
 * start what they made, and build a Docker image where Docker is running.
 *
 * Used by: the `outside-smoke` target of nx-plugin, which builds the packages first.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { isHelpRequested, printHelp } from "../../scripts/lib/help.mjs";
import { catalogOf, findWorkspaceRoot, workspacePackages } from "../../scripts/lib/workspace.mjs";

const HELP = {
	description: "Generate a project outside the stack from the packed packages, then install, type-check, test, build and start it.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Keep the temporary workspace and print its path.", flag: "--keep" },
	],
	usage: "node tools/nx-plugin/outside-smoke.mjs [--keep]",
};

const SCOPE = "@acme";
const GENERATED_SPEC = /\.(?:spec|test-helper)\.js$/u;
const WORKSPACE_STACK_DEPENDENCY = /"@gentlemans-stack\/[^"]+":\s*"workspace:/u;
const STACK_PATH = /\.\.\/(?:libs|platforms)\//u;
const EXAMPLE_NAME = /todo-/iu;
// Root dev dependencies an empty Nx workspace with TypeScript and Vitest starts with.
const ROOT_TOOLS = ["@nx/devkit", "@nx/js", "@nx/node", "@nx/vitest", "@types/node", "nx", "tslib", "typescript", "vite", "vitest"];
const APP_GENERATORS = new Set(["deployable-web-app", "docs-site"]);
const GENERATORS = [
	["model", "invoice"],
	["model", "rbac"],
	["model", "user"],
	["contract", "invoice"],
	["domain", "invoice"],
	["connector", "search"],
	[
		"mcp-server",
		"invoice-mcp",
		"--envPrefix=INVOICE",
		`--contractsPackage=${SCOPE}/invoice-contracts`,
		"--contractExport=invoiceContract",
		`--accessPolicyImport=${SCOPE}/rbac-model`,
		`--tokenPrefixImport=${SCOPE}/user-model`,
	],
	["deployable-service", "billing-api", "--contracts=invoice", "--domains=invoice"],
	["deployable-service", "gateway-api", "--platform=gcp", "--deploy=cloud-run", "--auth=iam"],
	["deployable-service", "worker-api", "--database=none", "--observability=none"],
	["docs-site", "handbook", "--designSystem=none"],
	["deployable-web-app", "shop-web", "--designSystem=none"],
	// Writes the starter design tokens and fonts, installs, and generates from them.
	["deployable-web-app", "admin-web", "--createDesignSystem=brand-ui"],
	["mobile-app", "pocket", "--orgId=com.acme", "--skipFlutter"],
];
const SERVICES = [
	{ mongo: true, name: "billing-api", otel: true, prefix: "BILLING_API" },
	{ mongo: true, name: "gateway-api", otel: true, prefix: "GATEWAY_API" },
	{ mongo: false, name: "worker-api", otel: false, prefix: "WORKER_API" },
];
const GENERATED = ["apps", "connectors", "contracts", "domains", "models", "services", "tools", "ui-libs"];
const APP_SCRIPT_PATH = /scripts\/(?:checks|docker|flutter|observability)\//u;
const EDITED = [".editorconfig", ".claude/skills/app-errors/SKILL.md"];
const NEW_PROJECTS = [
	"admin-web",
	"billing-api",
	"brand-ui",
	"design-tokens",
	"gateway-api",
	"handbook",
	"invoice-contracts",
	"invoice-domain",
	"invoice-mcp",
	"invoice-model",
	"rbac-model",
	"search-connector",
	"shop-web",
	"user-model",
	"worker-api",
];
// The project's own code that the MCP server imports.
const PROJECT_CODE = {
	"models/rbac-model": {
		source:
			'export const isIntentAllowedForAccessToken = (intent: string, scope: "read" | "write"): boolean =>\n\tscope === "write" || intent.endsWith(":read");\n',
		spec: 'it("lets a read token read", () => expect(isIntentAllowedForAccessToken("invoice:read", "read")).toBe(true));\n',
		specImport: 'import { isIntentAllowedForAccessToken } from "./index";\n',
	},
	"models/user-model": {
		source: 'export const ACCESS_TOKEN_PREFIX = "acme_pat_";\n',
		spec: 'it("names the token prefix", () => expect(ACCESS_TOKEN_PREFIX).toBe("acme_pat_"));\n',
		specImport: 'import { ACCESS_TOKEN_PREFIX } from "./index";\n',
	},
};

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const run = (cwd, command, args, env = {}) => {
	console.log(`> ${command} ${args.join(" ")}`);
	const result = spawnSync(command, args, {
		cwd,
		encoding: "utf8",
		env: { ...process.env, CI: "true", NX_DAEMON: "false", NX_NO_CLOUD: "true", NX_TUI: "false", ...env },
		maxBuffer: 64 * 1024 * 1024,
	});
	if (result.status !== 0) {
		throw new Error(`${command} ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`);
	}
	return result.stdout;
};

/** Pack the `dist-npm/` of every publishable package, as `{ name: tarball path }`. */
const packAll = (root, into) => {
	const tarballs = {};
	for (const [name, { dir }] of workspacePackages(root)) {
		const project = join(dir, "project.json");
		if (!(existsSync(project) && readJson(project).tags?.includes("publish:npm"))) {
			continue;
		}
		const outDir = join(dir, "dist-npm");
		// brand-assets publishes its source folder and is not used by any generator.
		if (!existsSync(join(outDir, "package.json"))) {
			assert.equal(name, "@gentlemans-stack/brand-assets", `${outDir} is not built. Build it first.`);
			continue;
		}
		const file = run(into, "npm", ["pack", outDir, "--silent"]).trim().split("\n").at(-1);
		tarballs[name] = join(into, file);
	}
	return tarballs;
};

/** Every file the plugin's sources hold must be in its tarball: npm leaves some names out without saying so. */
const checkPluginFiles = (root, tarball) => {
	const source = join(root, "tools/nx-plugin");
	const expected = globSync("generators/**/*", { cwd: source })
		.filter((file) => statSync(join(source, file)).isFile() && !GENERATED_SPEC.test(file))
		.map((file) => `package/${file}`);
	const packed = new Set(execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" }).split("\n"));
	assert.deepEqual(
		expected.filter((file) => !packed.has(file)),
		[],
		"files missing from the nx-plugin tarball"
	);
};

const createWorkspace = ({ root, tarballs, workspace }) => {
	const catalog = catalogOf(root);
	writeJson(join(workspace, "package.json"), {
		devDependencies: {
			"@gentlemans-stack/nx-plugin": `^${readJson(join(root, "tools/nx-plugin/package.json")).version}`,
			...Object.fromEntries(ROOT_TOOLS.map((name) => [name, catalog.get(name)])),
		},
		name: `${SCOPE}/source`,
		packageManager: readJson(join(root, "package.json")).packageManager,
		private: true,
	});
	writeFileSync(
		join(workspace, "pnpm-workspace.yaml"),
		[
			"packages:",
			'  - "packages/*"',
			"",
			"allowBuilds:",
			...["@parcel/watcher", "@swc/core", "esbuild", "mongodb-memory-server", "nx", "protobufjs", "unrs-resolver"].map(
				(name) => `  "${name}": true`
			),
			"  msgpackr-extract: false",
			"",
			"overrides:",
			...Object.entries(tarballs).map(([name, file]) => `  "${name}": "file:${file}"`),
			"",
		].join("\n")
	);
	writeJson(join(workspace, "nx.json"), {
		analytics: false,
		namedInputs: { default: ["{projectRoot}/**/*"], production: ["default", "!{projectRoot}/**/*.spec.ts"] },
		neverConnectToCloud: true,
		plugins: [
			{ options: { typecheck: { targetName: "typecheck" } }, plugin: "@nx/js/typescript" },
			{ options: { testMode: "run", testTargetName: "test" }, plugin: "@nx/vitest" },
		],
		targetDefaults: { "@nx/esbuild:esbuild": { cache: true, dependsOn: ["^build"] } },
	});
	const base = readJson(join(root, "tsconfig.base.json"));
	const { customConditions: _, ...compilerOptions } = base.compilerOptions;
	writeJson(join(workspace, "tsconfig.base.json"), { ...base, compilerOptions });
	writeJson(join(workspace, "tsconfig.json"), { compileOnSave: false, extends: "./tsconfig.base.json", files: [], references: [] });
};

const addProjectCode = (workspace) => {
	for (const [project, { source, spec, specImport }] of Object.entries(PROJECT_CODE)) {
		const index = join(workspace, project, "src/index.ts");
		writeFileSync(index, `${readFileSync(index, "utf8")}${source}`);
		const [file] = globSync("src/*.spec.ts", { cwd: join(workspace, project) });
		const path = join(workspace, project, file);
		writeFileSync(path, `${specImport}${readFileSync(path, "utf8")}${spec}`);
	}
};

/** Nothing generated may point into the stack's repository or take its scope. */
const checkGenerated = (workspace) => {
	const problems = [];
	const forbidden = [
		WORKSPACE_STACK_DEPENDENCY,
		STACK_PATH,
		EXAMPLE_NAME,
		new RegExp(`@gentlemans-stack/(?:${NEW_PROJECTS.join("|")})\\b`, "u"),
	];
	const files = [
		...GENERATED.flatMap((folder) =>
			globSync(`${folder}/**/*`, { cwd: workspace, exclude: ["**/node_modules/**", "**/fonts/**"] })
		),
		"package.json",
		"tsconfig.json",
	];
	// The docs site's link plugin is tested with made-up repo paths, which point nowhere.
	const checked = files.filter((name) => !name.endsWith("remark-repo-links.spec.ts") && statSync(join(workspace, name)).isFile());
	for (const file of checked) {
		const text = readFileSync(join(workspace, file), "utf8");
		for (const pattern of forbidden) {
			const match = pattern.exec(text);
			if (match) {
				problems.push(`${file}: ${match[0]}`);
			}
		}
	}
	for (const file of globSync("apps/*/{package,project}.json", { cwd: workspace })) {
		const match = APP_SCRIPT_PATH.exec(readFileSync(join(workspace, file), "utf8"));
		if (match) {
			problems.push(`${file}: ${match[0]}`);
		}
	}
	assert.deepEqual(problems, [], "generated files still point at the stack");
};

const waitForHealth = async ({ child, output, url }) => {
	for (let attempt = 0; attempt < 100; attempt += 1) {
		assert.equal(child.exitCode, null, `the service exited:\n${output.join("")}`);
		// biome-ignore lint/performance/noAwaitInLoops: polling until the service listens
		const response = await fetch(url).catch(() => undefined);
		if (response) {
			assert.equal(response.status, 200);
			return response.json();
		}
		await setTimeout(200);
	}
	throw new Error(`no answer from ${url}:\n${output.join("")}`);
};

/** A port nothing is listening on. A fixed one may be taken, for instance by an outgoing connection on the CI runner. */
const freePort = async () => {
	const server = createServer().listen(0);
	await once(server, "listening");
	const { port } = server.address();
	server.close();
	await once(server, "close");
	return port;
};

/** The generated write protocol on a built service: a repeated create is applied once, and an old version is refused. */
const checkWrites = async (url) => {
	const send = async ({ body, key, method, path }) => {
		const response = await fetch(`${url}api${path}`, {
			body: JSON.stringify(body),
			headers: {
				authorization: "Bearer user-1",
				"content-type": "application/json",
				...(key ? { "idempotency-key": key } : {}),
			},
			method,
		});
		return { body: await response.json(), status: response.status };
	};
	const create = { body: { name: "First" }, key: randomUUID(), method: "POST", path: "/invoices" };
	const first = await send(create);
	assert.equal(first.status, 200, JSON.stringify(first.body));
	assert.equal(first.body.version, 0);
	assert.deepEqual(await send(create), first, "a repeated create was applied twice");
	const update = { body: { name: "Second", version: 0 }, method: "PATCH", path: `/invoices/${first.body.id}` };
	const changed = await send({ ...update, key: randomUUID() });
	assert.equal(changed.status, 200, JSON.stringify(changed.body));
	assert.equal(changed.body.version, 1);
	const refused = await send({ ...update, key: randomUUID() });
	assert.equal(refused.status, 409, JSON.stringify(refused.body));
	assert.equal(refused.body.data?.cause, "version_outdated", JSON.stringify(refused.body));
};

/** The built migration step runs with the database's settings alone, finds nothing to do, and refuses a mistyped option. */
const checkMigrate = ({ cwd, name, uri }) => {
	const migrate = (...args) =>
		spawnSync(process.execPath, ["dist/migrate.js", ...args], {
			cwd,
			encoding: "utf8",
			env: { MONGO_URI: uri, NODE_ENV: "production", PATH: process.env.PATH },
		});
	for (const args of [["--dry-run"], []]) {
		const { status, stderr, stdout } = migrate(...args);
		assert.equal(status, 0, `${stdout}${stderr}`);
		assert.ok(stdout.includes("No migrations to run"), `${stdout}${stderr}`);
	}
	assert.equal(migrate("--dryrun").status, 1, "a mistyped option was accepted");
	console.log(`ok: ${name} runs its migration step`);
};

/** Start each built service with a local MongoDB only, and ask for its health route. */
const startServices = async (workspace) => {
	const { MongoMemoryReplSet } = createRequire(join(workspace, "domains/invoice-domain/package.json"))("mongodb-memory-server");
	// A replica set, because a call with a key runs in a transaction.
	const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
	try {
		// One at a time, so a failure names its service.
		for (const { mongo: usesMongo, name, otel, prefix } of SERVICES) {
			// biome-ignore lint/performance/noAwaitInLoops: the services start one at a time
			const port = await freePort();
			const cwd = join(workspace, "services", name);
			const output = [];
			if (usesMongo) {
				checkMigrate({ cwd, name, uri: mongo.getUri() });
			}
			const child = spawn(process.execPath, [...(otel ? ["--require", "./dist/instrument.js"] : []), "dist/main.js"], {
				cwd,
				env: {
					...process.env,
					[`${prefix}_API_ADDRESS`]: `http://localhost:${port}`,
					[`${prefix}_API_PORT`]: String(port),
					NODE_ENV: "production",
					...(usesMongo ? { MONGO_URI: mongo.getUri() } : {}),
				},
			});
			child.stdout.on("data", (data) => output.push(String(data)));
			child.stderr.on("data", (data) => output.push(String(data)));
			try {
				const health = await waitForHealth({ child, output, url: `http://localhost:${port}/` });
				assert.equal(health.status, "ok", JSON.stringify(health));
				assert.equal(health.service.name, `${SCOPE}/${name}`);
				console.log(`ok: ${name} answers its health route`);
				if (name === "billing-api") {
					await checkWrites(`http://localhost:${port}/`);
					console.log(`ok: ${name} applies a repeated create once and refuses an old version`);
				}
			} finally {
				child.kill();
			}
		}
	} finally {
		await mongo.stop();
	}
};

/**
 * Build one image with the published `stack-scripts docker-build`. The stack packages are not on npm yet, so their tarballs
 * go into the build context. Nx cannot prune a lockfile whose packages come from tarball overrides (it keeps the whole root
 * one), so the lockfile is made again inside `dist`, as its message suggests.
 */
export const buildImage = (workspace, name) => {
	if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
		console.log("skipped: Docker is not running, so no image was built");
		return;
	}
	run(workspace, "pnpm", ["nx", "prune", name]);
	const dist = join(workspace, "services", name, "dist");
	mkdirSync(join(dist, "tarballs"), { recursive: true });
	const overrides = globSync("*.tgz", { cwd: join(workspace, "../tarballs") }).map((file) => {
		copyFileSync(join(workspace, "../tarballs", file), join(dist, "tarballs", file));
		const manifest = execFileSync("tar", ["-xzOf", join(dist, "tarballs", file), "package/package.json"], { encoding: "utf8" });
		return `  "${JSON.parse(manifest).name}": "file:tarballs/${file}"`;
	});
	const config = join(dist, "pnpm-workspace.yaml");
	writeFileSync(config, `${readFileSync(config, "utf8").trimEnd()}\noverrides:\n${overrides.join("\n")}\n`);
	rmSync(join(dist, "pnpm-lock.yaml"));
	run(dist, "pnpm", ["install", "--lockfile-only"]);
	const service = join(workspace, "services", name);
	const dockerfile = join(service, "Dockerfile");
	writeFileSync(
		dockerfile,
		readFileSync(dockerfile, "utf8").replace("COPY dist .\n", "COPY dist .\nCOPY dist/tarballs tarballs\n")
	);
	// A name of its own, so removing it cannot touch an image the user has.
	const image = `outside-smoke-${process.pid}/${name}`;
	try {
		// The bin the `docker:build` target runs. Running the target itself would restore `dist` from the cache.
		run(service, join(workspace, "node_modules/.bin/stack-scripts"), ["docker-build", name], { DOCKER_IMAGE_NAME: image });
		console.log(`ok: built the Docker image of ${name}`);
	} finally {
		const { version } = readJson(join(service, "package.json"));
		spawnSync("docker", ["image", "rm", "--force", `${image}:latest`, `${image}:${version}`], { stdio: "inherit" });
	}
};

/** Run `project-files`, edit two of its files, and run it again: the edits stay. */
const checkProjectFiles = (workspace) => {
	const args = ["nx", "g", "@gentlemans-stack/nx-plugin:project-files", "--orgId=com.acme", "--interactive=false"];
	run(workspace, "pnpm", args);
	for (const file of EDITED) {
		writeFileSync(join(workspace, file), "# edited\n");
	}
	// The list of kept files is a warning, on stderr.
	const again = spawnSync("pnpm", args, { cwd: workspace, encoding: "utf8", env: { ...process.env, NX_DAEMON: "false" } });
	assert.equal(again.status, 0, again.stderr);
	for (const file of EDITED) {
		assert.equal(readFileSync(join(workspace, file), "utf8"), "# edited\n", `${file} was overwritten`);
		assert.ok(`${again.stdout}${again.stderr}`.includes(file), `${file} is not listed:\n${again.stdout}${again.stderr}`);
	}
	assert.ok(existsSync(join(workspace, "apps/pocket/analysis_options.yaml")));
	console.log("ok: project-files runs twice without overwriting an edited file");
};

/**
 * The starter tokens generate the Flutter constants, the generated app passes `flutter analyze`, and its tests pass `flutter test`.
 * Both run as the project's Nx targets, which are those commands. Skipped where Flutter is not installed, as in CI.
 */
const analyzeMobileApp = (workspace) => {
	if (spawnSync("flutter", ["--version"], { stdio: "ignore" }).status !== 0) {
		console.log("skipped: Flutter is not installed, so the mobile app was not analyzed or tested");
		return;
	}
	// Without --skipFlutter, both also run `flutter create` or `pub get` and the token generator.
	const plugin = "@gentlemans-stack/nx-plugin";
	// The default platforms, then the other two.
	run(workspace, "pnpm", ["nx", "g", `${plugin}:mobile-app`, "counter", "--orgId=com.acme"]);
	run(workspace, "pnpm", ["nx", "g", `${plugin}:mobile-app-rename`, "counter", "--newName=wallet"]);
	run(workspace, "pnpm", ["nx", "g", `${plugin}:mobile-app`, "desk", "--orgId=com.acme", "--platforms=macos,web"]);
	for (const app of ["wallet", "desk"]) {
		run(workspace, "pnpm", ["nx", "run", `${app}:analyze`, "--outputStyle=static"]);
		run(workspace, "pnpm", ["nx", "run", `${app}:test`, "--outputStyle=static"]);
	}
	run(workspace, "pnpm", ["nx", "run", "design-tokens:generate-check", "--outputStyle=static"]);
	console.log("ok: the renamed mobile app and the desktop and web app pass flutter analyze and flutter test");
};

export const outsideSmoke = async ({ keep = false } = {}) => {
	const root = findWorkspaceRoot(import.meta.dirname);
	const temp = mkdtempSync(join(tmpdir(), "outside-smoke-"));
	const workspace = join(temp, "workspace");
	const packed = join(temp, "tarballs");
	mkdirSync(workspace);
	mkdirSync(packed);
	try {
		const tarballs = packAll(root, packed);
		checkPluginFiles(root, tarballs["@gentlemans-stack/nx-plugin"]);
		createWorkspace({ root, tarballs, workspace });
		run(workspace, "pnpm", ["install", "--no-frozen-lockfile"]);
		for (const [generator, name, ...options] of GENERATORS) {
			run(workspace, "pnpm", ["nx", "g", `@gentlemans-stack/nx-plugin:${generator}`, name, ...options]);
			// Nx loads each app's Vite config for the next run, so the app needs its dependencies first, as a user would.
			if (APP_GENERATORS.has(generator)) {
				run(workspace, "pnpm", ["install", "--no-frozen-lockfile"]);
			}
		}
		checkGenerated(workspace);
		checkProjectFiles(workspace);
		addProjectCode(workspace);
		run(workspace, "pnpm", ["install", "--no-frozen-lockfile"]);
		// The Flutter app is checked on its own, where Flutter is installed.
		// Build afterwards: esbuild empties the `dist` that `tsc --build` writes its declarations to.
		for (const targets of [["typecheck", "test"], ["build"]]) {
			run(workspace, "pnpm", ["nx", "run-many", "-t", ...targets, "--exclude=pocket", "--outputStyle=static"]);
		}
		for (const site of ["apps/handbook/dist/client/index.html", "apps/shop-web/.output/server/index.mjs"]) {
			assert.ok(existsSync(join(workspace, site)), `${site} was not built`);
		}
		// The generated app's capture.yaml is accepted by the installed tool. `check` starts nothing.
		run(workspace, "pnpm", ["exec", "stack-capture", "check", "--root", "apps/pocket"]);
		console.log("ok: the installed stack-capture accepts the generated capture.yaml");
		analyzeMobileApp(workspace);
		await startServices(workspace);
		buildImage(workspace, "worker-api");
		console.log("ok: the generators work outside the stack");
	} finally {
		if (keep) {
			console.log(`kept ${temp}`);
		} else {
			rmSync(temp, { force: true, recursive: true });
		}
	}
};

if (import.meta.main) {
	const args = process.argv.slice(2);
	if (isHelpRequested(args)) {
		printHelp(HELP);
		process.exit(0);
	}
	await outsideSmoke({ keep: args.includes("--keep") });
}
