#!/usr/bin/env node
/**
 * Wait until npm serves the tarball of every publishable package of a release tag.
 *
 * npm accepts a publish before its CDN serves the file, so an install minutes later can get a 404. Asks for each tarball
 * until it answers 200, and exits 1 with the ones still missing at the timeout.
 *
 * Used by: the Release workflow, before it creates the GitHub release.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description: "Wait until npm serves the tarball of every publishable package of a release tag.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Read the packages from this git ref, not from the tag.", flag: "--ref <ref>" },
		{ description: "The registry to ask (default https://registry.npmjs.org).", flag: "--registry-url <url>" },
		{ description: "How long to wait for all of them (default 420).", flag: "--timeout <seconds>" },
		{ description: "How long to wait between rounds (default 10).", flag: "--interval <seconds>" },
	],
	usage: "node scripts/release/wait-for-tarballs.mjs <v-tag> [--ref <ref>] [--timeout <seconds>]",
};

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}
const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: {
		interval: { default: "10", type: "string" },
		ref: { type: "string" },
		"registry-url": { default: "https://registry.npmjs.org", type: "string" },
		timeout: { default: "420", type: "string" },
	},
});
if (positionals.length !== 1) {
	throw new Error(`Usage: ${HELP.usage}`);
}

// Without --registry the plan selects every publishable package, which is what a release has to serve.
const plan = JSON.parse(
	execFileSync(
		process.execPath,
		[join(import.meta.dirname, "release-plan.mjs"), positionals[0], "--json", ...(values.ref ? ["--ref", values.ref] : [])],
		{ encoding: "utf8" }
	)
);
const registry = values["registry-url"].replace(/\/$/u, "");
let missing = plan.selected.map(({ name }) => `${registry}/${name}/-/${name.split("/").at(-1)}-${plan.version}.tgz`);
const total = missing.length;

const isServed = async (url) => {
	try {
		const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(30_000) });
		return response.status === 200;
	} catch {
		// A dropped connection is tried again in the next round.
		return false;
	}
};

const deadline = Date.now() + Number(values.timeout) * 1000;
while (true) {
	// biome-ignore lint/performance/noAwaitInLoops: each round asks again for what the last one did not get
	const served = await Promise.all(missing.map(isServed));
	missing = missing.filter((_url, index) => !served[index]);
	if (missing.length === 0) {
		console.log(`npm serves all ${total} tarballs of ${plan.tag}.`);
		break;
	}
	if (Date.now() >= deadline) {
		console.error(`Still not served after ${values.timeout} s:\n${missing.map((url) => `  ${url}`).join("\n")}`);
		process.exitCode = 1;
		break;
	}
	console.log(`Waiting for ${missing.length} of ${total} tarballs.`);
	await sleep(Number(values.interval) * 1000);
}
