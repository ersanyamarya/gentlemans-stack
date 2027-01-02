/**
 * The logic of `release-check.mjs` that needs no Docker or network: the product variants, the clean environment of a new user,
 * the precondition checks, and the edits that make a generated project's workflows runnable with act.
 *
 * Used by: `release-check.mjs` and `check-identity.mjs`.
 */
import { createConnection } from "node:net";

/** One `check-identity.mjs` run each, and the same set as the matrix of `.github/workflows/identity.yml`. `act` marks the two
 * fresh projects whose own workflows run: a web and an app project with the default answers. */
export const VARIANTS = [
	{ act: "web", args: ["--identity", "better-auth"], name: "web" },
	{ args: ["--identity", "better-auth", "--drop-example"], name: "web-drop-example" },
	{ args: ["--identity", "better-auth", "--no-sign-in"], name: "web-no-sign-in" },
	{ args: ["--identity", "better-auth", "--drop-example", "--no-sign-in"], name: "web-drop-example-no-sign-in" },
	{ act: "app", args: ["--identity", "firebase"], name: "app" },
	{ args: ["--identity", "firebase", "--drop-example"], name: "app-drop-example" },
	// identity.yml runs guests without the browser test.
	{ args: ["--identity", "firebase", "--allow-guests", "--no-browser"], name: "app-guests" },
];

/** What a new user's shell has: no `.env`, no emulator host, no service settings, no CI. */
const KEPT_VARIABLES = ["HOME", "LANG", "LC_ALL", "LOGNAME", "PATH", "SHELL", "TERM", "TMPDIR", "USER"];

export const cleanEnv = (env, extra = {}) => ({
	...Object.fromEntries(Object.entries(env).filter(([key]) => KEPT_VARIABLES.includes(key) || key.startsWith("npm_config_"))),
	LEFTHOOK: "0",
	NX_DAEMON: "false",
	...extra,
});

/** Every port a check run binds: LOCAL_INFRA, the services, chromedriver, the Auth emulator and the web app's e2e. */
export const PORTS = [1025, 4200, 4444, 6379, 8025, 9099, 27_017, 33_001, 33_002];

const listening = (port, host) =>
	new Promise((done) => {
		const socket = createConnection({ host, port });
		socket.setTimeout(1000, () => {
			socket.destroy();
			done(false);
		});
		socket.on("connect", () => {
			socket.destroy();
			done(true);
		});
		socket.on("error", () => done(false));
	});

export const busyPorts = async (ports) => {
	const busy = await Promise.all(
		ports.map(async (port) => ((await listening(port, "127.0.0.1")) || (await listening(port, "::1")) ? port : undefined))
	);
	return busy.filter((port) => port !== undefined);
};

/** One line for each thing that stops a run. */
export const preflightProblems = ({ busy, dirty, freeGb, minFreeGb, missing }) => [
	...(dirty ? [`The working tree is not clean; release:check tests the committed HEAD:\n${dirty}`] : []),
	...(missing.length > 0 ? [`Missing tools: ${missing.join(", ")}.`] : []),
	...(busy.length > 0
		? [`Ports in use: ${busy.join(", ")}. Stop what holds them (this script never stops your containers or servers).`]
		: []),
	...(freeGb < minFreeGb ? [`Only ${freeGb.toFixed(1)} GB of disk free; a run needs ${minFreeGb} GB (--min-free-gb).`] : []),
];

const JOBS_LINE = /^jobs:\s*$/mu;
const JOB_START = /^ {2}(?<id>[\w-]+):\s*$/u;

/** The top-level jobs of a workflow as [id, lines]. */
const splitJobs = (yaml) => {
	const match = JOBS_LINE.exec(yaml);
	if (!match) {
		throw new Error("The workflow has no jobs.");
	}
	const head = yaml.slice(0, match.index + match[0].length);
	const jobs = [];
	const lead = [];
	for (const line of yaml.slice(head.length + 1).split("\n")) {
		const start = JOB_START.exec(line);
		if (start) {
			jobs.push({ id: start.groups.id, lines: [line] });
		} else {
			(jobs.at(-1)?.lines ?? lead).push(line);
		}
	}
	return { head, jobs, lead };
};

export const jobIds = (yaml) => splitJobs(yaml).jobs.map(({ id }) => id);

/** The workflow with only the job `id`. */
export const keepOnlyJob = (yaml, id) => {
	const { head, jobs, lead } = splitJobs(yaml);
	const job = jobs.find((candidate) => candidate.id === id);
	if (!job) {
		throw new Error(`The workflow has no job "${id}".`);
	}
	return [head, ...lead, ...job.lines].join("\n");
};

/** `nx-set-shas` asks GitHub for the last green run, which act has no answer to. NX_BASE and NX_HEAD replace it. */
export const dropSetShas = (yaml) => yaml.replace(/^ +- uses: nrwl\/nx-set-shas@[^\n]*\n(?: {8,}[^\n]*\n)*/gmu, "");

/** Steps that act cannot run: its artifact server refuses `upload-artifact@v7`, and the Lighthouse action fails to load its
 * own modules in it. Neither is about the project, and the steps around them still run. */
const ACT_CANNOT =
	/^(?<indent> +)- (?:[^\n]*\n\k<indent> {2})??uses: (?:actions\/upload-artifact|treosh\/lighthouse-ci-action)@[^\n]*\n(?:\k<indent> {2}[^\n]*\n)*/gmu;

export const dropActSteps = (yaml) => yaml.replace(ACT_CANNOT, "");

/**
 * What runs of a generated project's `ci.yml`. The `verify` job calls `_verify.yml`, whose jobs run one at a time. A job that is
 * not listed here is reported as skipped with no reason, so a new job cannot go unnoticed.
 */
export const VERIFY_JOBS = {
	changes: { skip: "only feeds the flutter job" },
	e2e: { bind: true },
	"e2e-web": { skip: "no Flutter SDK for Linux arm64; check-identity runs the browser test on this machine" },
	flutter: { skip: "no Flutter SDK for Linux arm64; check-identity runs analyze, test, build-web and codegen-check here" },
	packages: {},
	"stack-sync": {},
	test: {},
	trail: { skip: "runs on pull requests only" },
	verify: {},
};
export const CI_JOBS = { budgets: {}, site: {}, verify: {} };

/** Workflows of a project that need GitHub itself. */
export const SKIPPED_WORKFLOWS = {
	"deploy-cloud-run.yml": "needs Google Cloud and GitHub's OIDC",
	"docs.yml": "deploys to GitHub Pages",
	"security.yml": "needs GitHub's code scanning and dependency graph",
};

export const formatDuration = (milliseconds) => {
	const seconds = Math.round(milliseconds / 1000);
	return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
};
