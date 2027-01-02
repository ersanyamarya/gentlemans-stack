/**
 * Check HEAD the way a new user would meet it, then record it so its release tag can be pushed. It clones HEAD into a temporary
 * folder and there runs the stack's gates, makes every product variant with `check-identity.mjs` (tests first with no `.env`, no
 * emulator and no infrastructure), and runs a fresh web and app project's own CI with act. It never stops your containers or
 * servers: free the ports first. It belongs to the stack: init-project removes it.
 *
 * Used by: you before tagging a release (`pnpm release:check`). The pre-push hook reads its record.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
	appendFileSync,
	closeSync,
	cpSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readdirSync,
	readFileSync,
	rmSync,
	statfsSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { startLocalPackages } from "../lib/local-packages.mjs";
import {
	busyPorts,
	CI_JOBS,
	cleanEnv,
	dropActSteps,
	dropSetShas,
	formatDuration,
	jobIds,
	keepOnlyJob,
	PORTS,
	preflightProblems,
	SKIPPED_WORKFLOWS,
	VARIANTS,
	VERIFY_JOBS,
} from "./release-check-lib.mjs";
import { addRecord, RECORD_FILE } from "./release-record.mjs";

const HELP = {
	description:
		"Check the committed HEAD: the stack's gates, every product variant, and fresh projects' own CI with act. On full success, record it for the release tag check.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{
			description: "Run only the steps whose name matches. Such a run is never recorded.",
			flag: "--only <regex>",
		},
		{ description: "Disk space a run must have free (default 8).", flag: "--min-free-gb <n>" },
		{ description: "Keep the temporary folder and projects.", flag: "--keep" },
	],
	usage: "node scripts/release/release-check.mjs [--only <regex>] [--min-free-gb <n>] [--keep]",
};
const argv = process.argv.slice(2);
if (isHelpRequested(argv)) {
	printHelp(HELP);
	process.exit(0);
}
const { values } = parseArgs({
	options: { keep: { type: "boolean" }, "min-free-gb": { type: "string" }, only: { type: "string" } },
});
const only = values.only ? new RegExp(values.only, "u") : undefined;
const minFreeGb = Number(values["min-free-gb"] ?? 8);
if (!Number.isFinite(minFreeGb)) {
	throw new TypeError(`Usage: ${HELP.usage}`);
}

const root = resolve(import.meta.dirname, "..", "..");
const STACK_COMPOSE = "gentlemans-stack";
/** The compose project of every container a run starts, so a `down` can never reach the stack's own. */
const COMPOSE = "release-check";
/** A Docker volume with the packages the act jobs downloaded, so only the first job of the first run fetches them. */
const PNPM_STORE = "release-check-pnpm-store";

const output = (command, args, options = {}) =>
	execFileSync(command, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options }).trim();
const has = (command) => spawnSync("which", [command], { stdio: "ignore" }).status === 0;
const gigabytes = (folder) => {
	const { bavail, bsize } = statfsSync(folder);
	return (bavail * bsize) / 1024 ** 3;
};

const head = output("git", ["rev-parse", "HEAD"]);
const tree = output("git", ["rev-parse", "HEAD^{tree}"]);
const missing = ["act", "chromedriver", "docker", "flutter", "java", "pnpm"].filter((tool) => !has(tool));
if (!missing.includes("docker") && spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
	missing.push("a running Docker");
}
const problems = preflightProblems({
	busy: await busyPorts(PORTS),
	dirty: output("git", ["status", "--porcelain"]),
	freeGb: gigabytes(tmpdir()),
	minFreeGb,
	missing,
});
if (problems.length > 0) {
	console.error(`release:check cannot start:\n- ${problems.join("\n- ")}`);
	process.exit(1);
}

const temporary = mkdtempSync(join(tmpdir(), "release-check-"));
const logs = join(temporary, "logs");
mkdirSync(logs);
const stack = join(temporary, "stack");
const dockerHost = process.env.DOCKER_HOST ?? output("docker", ["context", "inspect", "-f", "{{.Endpoints.docker.Host}}"]);
let env = cleanEnv(process.env, { DOCKER_HOST: dockerHost });

const results = [];
const skipped = [];
let stepNumber = 0;

/** Run one command with its output in a log file. Returns whether it passed. */
const logged = (log, file, args, options) => {
	const descriptor = openSync(log, "a");
	const result = spawnSync(file, args, { cwd: stack, env, stdio: ["ignore", descriptor, descriptor], ...options });
	closeSync(descriptor);
	if (result.signal === "SIGINT" || result.signal === "SIGTERM") {
		throw new Error(`Stopped by ${result.signal}.`);
	}
	if (result.error) {
		appendFileSync(log, `${result.error.message}\n`);
	}
	return result.status === 0;
};

/** A named step, timed. `work` gets its log file and says whether it passed. */
const step = (name, work, { always = false } = {}) => {
	if (!always && only && !only.test(name)) {
		return;
	}
	stepNumber += 1;
	const log = join(logs, `${String(stepNumber).padStart(2, "0")}-${name.replace(/\W+/gu, "-")}.log`);
	console.log(`\n==> ${name}  (log: ${log})`);
	const started = Date.now();
	let passed = false;
	try {
		passed = work(log);
	} catch (error) {
		appendFileSync(log, `${error.stack}\n`);
		if (error.message.startsWith("Stopped by")) {
			throw error;
		}
	}
	const duration = formatDuration(Date.now() - started);
	if (!passed && existsSync(log)) {
		console.log(readFileSync(log, "utf8").split("\n").slice(-40).join("\n"));
	}
	console.log(`${passed ? "ok    " : "FAILED"} ${name}  ${duration}  (${gigabytes(temporary).toFixed(1)} GB free)`);
	results.push({ duration, log, name, passed });
	return passed;
};

/** The state of the stack's own containers and volumes, which no step may change. */
const stackDocker = () => {
	const filter = `label=com.docker.compose.project=${STACK_COMPOSE}`;
	const ids = output("docker", ["ps", "-aq", "--no-trunc", "--filter", filter]).split("\n").filter(Boolean).sort();
	const containers = ids.length
		? output("docker", ["inspect", "-f", "{{.Id}} {{.State.Status}} {{.State.StartedAt}} {{.State.FinishedAt}}", ...ids])
		: "";
	const volumes = output("docker", ["volume", "ls", "-q", "--filter", filter]);
	return `${containers}\n${volumes}`;
};
const stackBefore = stackDocker();
const stackUntouched = (log) => {
	const now = stackDocker();
	appendFileSync(log, `before:\n${stackBefore}\nafter:\n${now}\n`);
	return now === stackBefore;
};

const tracked = (dir) =>
	output("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: dir })
		.split("\0")
		.filter((file) => file && existsSync(join(dir, file)) && !lstatSync(join(dir, file)).isDirectory());

/** A copy of a generated project as its first push would have it: an empty commit, then everything git would add. */
const actCopy = (project, copy, npmrc) => {
	for (const file of tracked(project)) {
		mkdirSync(dirname(join(copy, file)), { recursive: true });
		cpSync(join(project, file), join(copy, file), { recursive: true, verbatimSymlinks: true });
	}
	// The job containers use the host's network, so the registry on this machine answers them too.
	appendFileSync(join(copy, ".npmrc"), `\n${readFileSync(npmrc, "utf8")}`);
	// A commit would start git's cleanup in the background, which moves files while act copies them.
	const settings = ["user.name=release-check", "user.email=release-check@localhost", "gc.auto=0", "maintenance.auto=false"];
	const git = (...args) =>
		execFileSync("git", [...settings.flatMap((setting) => ["-c", setting]), ...args], { cwd: copy, stdio: "ignore" });
	git("init", "-q", "-b", "main");
	git("commit", "-q", "--allow-empty", "--no-verify", "-m", "chore: Start");
	git("add", "-A");
	git("add", "-f", ".npmrc");
	git("commit", "-q", "--no-verify", "-m", "feat: Add the project");
};

const act = (log, copy, job, { bind }) =>
	logged(
		log,
		"act",
		[
			"push",
			"-W",
			".github/workflows/ci.yml",
			"-j",
			job,
			"--rm",
			"--pull=false",
			"--no-cache-server",
			"--container-daemon-socket",
			"unix:///var/run/docker.sock",
			"--env",
			`COMPOSE_PROJECT_NAME=${COMPOSE}`,
			"--container-options",
			`--volume ${PNPM_STORE}:/pnpm-store`,
			"--env",
			"pnpm_config_store_dir=/pnpm-store",
			"--env",
			"NX_BASE=HEAD~1",
			"--env",
			"NX_HEAD=HEAD",
			...(process.arch === "arm64" ? ["--container-architecture", "linux/arm64"] : []),
			// Compose bind-mounts files of the project, so their paths must be the same inside the job and on this machine.
			...(bind ? ["--bind"] : []),
		],
		{ cwd: copy }
	);

/** Our own compose project only, by its label. */
const removeOurContainers = (log) => logged(log, "docker", ["compose", "-p", COMPOSE, "down", "--volumes"], { cwd: temporary });

/** One job of a generated project's CI, in a fresh copy of it. */
const runJob = ({ bind, caller, ci, inner, kind, log, name, project, verify }) => {
	const copy = join(temporary, `act-${kind}-${name}`);
	actCopy(project, copy, env.npm_config_userconfig);
	writeFileSync(join(copy, ".github/workflows/ci.yml"), keepOnlyJob(ci, caller));
	if (inner) {
		writeFileSync(join(copy, ".github/workflows/_verify.yml"), dropSetShas(keepOnlyJob(verify, inner)));
	}
	for (const file of readdirSync(join(copy, ".github/workflows"))) {
		const workflow = join(copy, ".github/workflows", file);
		writeFileSync(workflow, dropActSteps(readFileSync(workflow, "utf8")));
	}
	let jobPassed = false;
	try {
		jobPassed = act(log, copy, caller, { bind });
	} finally {
		if (bind) {
			removeOurContainers(log);
		}
		if (!values.keep) {
			rmSync(copy, { force: true, recursive: true });
		}
	}
	return stackUntouched(log) && jobPassed;
};

const runProjectCi = (kind, project) => {
	const workflows = join(project, ".github/workflows");
	const ci = readFileSync(join(workflows, "ci.yml"), "utf8");
	const verify = readFileSync(join(workflows, "_verify.yml"), "utf8");
	for (const file of readdirSync(workflows).filter((name) => SKIPPED_WORKFLOWS[name])) {
		skipped.push(`${kind}: ${file} (${SKIPPED_WORKFLOWS[file]})`);
	}
	skipped.push(`${kind}: Lighthouse and artifact uploads (act cannot run those steps)`);
	const jobs = jobIds(ci).flatMap((caller) => {
		if (!CI_JOBS[caller]) {
			skipped.push(`${kind}: ci.yml job ${caller} (release-check does not know it)`);
			return [];
		}
		if (caller !== "verify") {
			return [{ caller, name: caller }];
		}
		return jobIds(verify).flatMap((inner) => {
			const known = VERIFY_JOBS[inner] ?? { skip: "release-check does not know it" };
			// An empty input turns the job off, as in the project's own CI.
			const off = inner === "e2e" && ci.includes('e2e-project: ""');
			if (known.skip || off) {
				skipped.push(`${kind}: ${inner} (${off ? "ci.yml turns it off" : known.skip})`);
				return [];
			}
			return [{ bind: known.bind, caller, inner, name: inner }];
		});
	});
	for (const job of jobs) {
		step(`act ${kind}: ${job.name}`, (log) => runJob({ ...job, ci, kind, log, project, verify }));
	}
};

/** The names the CI steps of a fresh project can have, or none for a variant whose CI does not run. */
const ciStepNames = (kind) => (kind ? Object.keys({ ...CI_JOBS, ...VERIFY_JOBS }).map((job) => `act ${kind}: ${job}`) : []);

/** One product variant, and the CI of its project when it is one of the two fresh ones. */
const checkVariant = ({ act: kind, args, name }) => {
	const folder = join(temporary, name);
	mkdirSync(folder);
	const made = step(
		`variant ${name}`,
		(log) => {
			const ok = logged(log, "node", ["scripts/checks/check-identity.mjs", ...args, "--new-user", "--temporary", folder]);
			return stackUntouched(log) && ok;
		},
		{ always: true }
	);
	const project = join(folder, "acme-app");
	if (
		kind &&
		(!only || ciStepNames(kind).some((label) => only.test(label))) &&
		existsSync(join(project, ".github/workflows/ci.yml"))
	) {
		if (!made) {
			console.log("The variant failed; its CI still runs, to find everything in one go.");
		}
		runProjectCi(kind, project);
	}
	if (!values.keep) {
		rmSync(folder, { force: true, recursive: true });
	}
};

let registry;
const cleanUp = () => {
	registry?.stop();
	if (!values.keep) {
		for (const entry of readdirSync(temporary).filter((name) => name !== "logs")) {
			rmSync(join(temporary, entry), { force: true, recursive: true });
		}
	}
};
process.on("exit", cleanUp);

step(
	"clone HEAD and install",
	(log) =>
		logged(log, "git", ["clone", "-q", "--no-checkout", root, stack], { cwd: temporary }) &&
		logged(log, "git", ["checkout", "-q", "--detach", head]) &&
		logged(log, "pnpm", ["install", "--frozen-lockfile"]),
	{ always: true }
);
if (results.every((result) => result.passed)) {
	step("stack: verify", (log) => logged(log, "pnpm", ["verify"]));
	step("stack: test:scripts", (log) => logged(log, "pnpm", ["test:scripts"]));
	step("stack: docs-lint", (log) => logged(log, "node", ["scripts/checks/docs-lint.mjs"]));
	step("stack: pack-smoke", (log) => logged(log, "pnpm", ["nx", "run-many", "-t", "pack-smoke"]));
	step("stack: outside-smoke", (log) => logged(log, "pnpm", ["nx", "run", "nx-plugin:outside-smoke"]));

	// A project is also made when only one of its CI jobs was asked for.
	const variants = VARIANTS.filter(
		({ act: kind, name }) => !only || [`variant ${name}`, ...ciStepNames(kind)].some((label) => only.test(label))
	);
	if (variants.length > 0) {
		const home = join(temporary, "registry");
		mkdirSync(home);
		console.log("\n==> local registry: build and publish the packages");
		registry = await startLocalPackages({ dir: home, env, stack });
		env = { ...registry.env, STACK_LOCAL_REGISTRY: "1" };
	}
	for (const variant of variants) {
		checkVariant(variant);
	}
}

console.log(`\nrelease:check of ${head.slice(0, 8)}`);
for (const { duration, log, name, passed } of results) {
	console.log(`  ${passed ? "ok    " : "FAILED"} ${duration.padStart(7)}  ${name}${passed ? "" : `  ${log}`}`);
}
for (const line of skipped) {
	console.log(`  skipped        ${line}`);
}
const allPassed = results.length > 0 && results.every((result) => result.passed);
const unchanged = output("git", ["rev-parse", "HEAD"]) === head && output("git", ["status", "--porcelain"]) === "";
if (!allPassed) {
	console.log(`\nFailed. Logs: ${logs}`);
} else if (only) {
	console.log("\nPassed, but --only ran part of the check, so nothing is recorded.");
} else if (unchanged) {
	addRecord(root, { commit: head, date: new Date().toISOString(), tree });
	console.log(`\nPassed. Recorded in ${RECORD_FILE}: its release tag can be pushed.`);
	if (!values.keep) {
		rmSync(logs, { force: true, recursive: true });
	}
} else {
	console.log("\nPassed, but HEAD or the working tree changed during the run, so nothing is recorded.");
}
// An explicit exit: the local registry would keep the process alive.
process.exit(allPassed ? 0 : 1);
