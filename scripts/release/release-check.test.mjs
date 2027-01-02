import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
	busyPorts,
	CI_JOBS,
	cleanEnv,
	dropActSteps,
	dropSetShas,
	formatDuration,
	jobIds,
	keepOnlyJob,
	preflightProblems,
	VARIANTS,
	VERIFY_JOBS,
} from "./release-check-lib.mjs";
import { addRecord, hasRecord, readRecords } from "./release-record.mjs";

const FLAGS = /--(?:drop-example|no-sign-in|allow-guests)/gu;
const NO_JOB = /no job "c"/u;
const NO_JOBS = /no jobs/u;
const root = resolve(import.meta.dirname, "..", "..");
const workflow = (name) => readFileSync(join(root, ".github/workflows", name), "utf8");

const HOOK_FILES = /^ +files: /mu;
const HOOK_RUN = /run: .*\{files\}/u;

test("the variants cover every flag of the identity workflow's matrix", () => {
	const identity = workflow("identity.yml");
	const flags = new Set(identity.match(FLAGS));
	const has = (identityName, ...wanted) =>
		VARIANTS.some(
			({ args }) => args.includes(identityName) && [...flags].every((flag) => args.includes(flag) === wanted.includes(flag))
		);
	// web: example x sign-in. app: example, plus guests with the example.
	for (const combination of [[], ["--drop-example"], ["--no-sign-in"], ["--drop-example", "--no-sign-in"]]) {
		assert.ok(has("better-auth", ...combination), `web ${combination}`);
	}
	for (const combination of [[], ["--drop-example"], ["--allow-guests"]]) {
		assert.ok(has("firebase", ...combination), `app ${combination}`);
	}
	assert.deepEqual([...flags].sort(), ["--allow-guests", "--drop-example", "--no-sign-in"]);
});

test("a fresh web and a fresh app project run their own CI", () => {
	assert.deepEqual(
		VARIANTS.flatMap(({ act }) => act ?? []),
		["web", "app"]
	);
});

test("release-check knows every job of the stack's CI workflows", () => {
	assert.deepEqual(
		jobIds(workflow("_verify.yml")).filter((id) => !VERIFY_JOBS[id]),
		[]
	);
	assert.deepEqual(
		jobIds(workflow("ci.yml")).filter((id) => !CI_JOBS[id]),
		[]
	);
});

test("keepOnlyJob keeps the header and one whole job", () => {
	const yaml = "on:\n  push:\njobs:\n  a:\n    steps:\n      - run: a\n\n  # about b\n  b:\n    needs: a\n";
	assert.equal(keepOnlyJob(yaml, "a"), "on:\n  push:\njobs:\n  a:\n    steps:\n      - run: a\n\n  # about b");
	assert.equal(keepOnlyJob(yaml, "b"), "on:\n  push:\njobs:\n  b:\n    needs: a\n");
	assert.throws(() => keepOnlyJob(yaml, "c"), NO_JOB);
	assert.throws(() => jobIds("on: push\n"), NO_JOBS);
});

test("dropSetShas removes only the nx-set-shas step", () => {
	const verify = workflow("_verify.yml");
	const dropped = dropSetShas(verify);
	assert.ok(verify.includes("nx-set-shas"));
	assert.ok(!dropped.includes("nx-set-shas"));
	assert.ok(!dropped.includes("main-branch-name"));
	assert.ok(dropped.includes("pnpm nx affected -t test"));
	assert.ok(dropped.includes("- id: affected"));
});

test("dropActSteps removes the steps act cannot run and nothing after them", () => {
	const dropped = dropActSteps(workflow("_budgets.yml"));
	assert.ok(!dropped.includes("upload-artifact"));
	assert.ok(!dropped.includes("retention-days"));
	assert.ok(!dropped.includes("lighthouse-ci-action"));
	assert.ok(!dropped.includes("artifactName"));
	assert.ok(dropped.includes("check-bundle-size.mjs"));
	assert.ok(dropped.includes("if: inputs.e2e"));
	assert.ok(dropped.includes("save-caches"));
});

test("a new user's environment has no service settings, emulator or CI", () => {
	const env = cleanEnv(
		{ CI: "1", FIREBASE_AUTH_EMULATOR_HOST: "x", HOME: "/h", MONGO_URL: "y", npm_config_userconfig: "/rc", PATH: "/p" },
		{ EXTRA: "1" }
	);
	assert.deepEqual(env, {
		EXTRA: "1",
		HOME: "/h",
		LEFTHOOK: "0",
		NX_DAEMON: "false",
		npm_config_userconfig: "/rc",
		PATH: "/p",
	});
});

test("preflight names every problem, and none when all is well", () => {
	const good = { busy: [], dirty: "", freeGb: 20, minFreeGb: 8, missing: [] };
	assert.deepEqual(preflightProblems(good), []);
	const problems = preflightProblems({ busy: [6379], dirty: " M a", freeGb: 5, minFreeGb: 8, missing: ["act"] }).join("\n");
	for (const part of ["not clean", "Missing tools: act", "Ports in use: 6379", "Only 5.0 GB"]) {
		assert.ok(problems.includes(part), problems);
	}
});

test("busyPorts finds a port someone listens on", async () => {
	const server = createServer();
	await new Promise((done) => server.listen(0, "127.0.0.1", done));
	const { port } = server.address();
	assert.deepEqual(await busyPorts([port]), [port]);
	await new Promise((done) => server.close(done));
	assert.deepEqual(await busyPorts([port]), []);
});

test("durations read as seconds or minutes", () => {
	assert.equal(formatDuration(9400), "9s");
	assert.equal(formatDuration(125_000), "2m 05s");
});

test("a record is found by tree, and a new one replaces the old", () => {
	const folder = mkdtempSync(join(tmpdir(), "release-record-"));
	assert.equal(hasRecord(folder, "t1"), false);
	addRecord(folder, { commit: "a", tree: "t1" });
	addRecord(folder, { commit: "b", tree: "t1" });
	addRecord(folder, { commit: "c", tree: "t2" });
	assert.deepEqual(readRecords(folder), [
		{ commit: "b", tree: "t1" },
		{ commit: "c", tree: "t2" },
	]);
	assert.equal(hasRecord(folder, "t2"), true);
	rmSync(folder, { force: true, recursive: true });
});

test("the release tag hook runs on a push that changes no files", () => {
	const hooks = readFileSync(new URL("../../lefthook.yml", import.meta.url), "utf8");
	const job = hooks.slice(hooks.indexOf("- name: release tag"), hooks.indexOf("- name: verify"));

	// lefthook skips a job on a tag push unless it has its own file list and its command uses it.
	assert.match(job, HOOK_FILES);
	assert.match(job, HOOK_RUN);
});
