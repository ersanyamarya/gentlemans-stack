/**
 * Put new package names on npm by hand, once, and give each a trusted publisher.
 *
 * npm's trusted publishing cannot create a package name, so the first version of a new package is a release candidate that
 * a person publishes; after `--trust`, the release tag publishes the real version through `release.yml`. A package is new
 * while npm has no version of it other than release candidates. Without `--publish` or `--trust` nothing changes anywhere.
 * npm asks for two-factor approval in the terminal; this script never reads or prints a token.
 *
 * Used by: the maintainer, when a release adds packages (see "Releasing" in `docs/ci-cd.md`).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot } from "../lib/project.mjs";
import { workspacePackages } from "../lib/workspace.mjs";
import { buildPackage } from "./build-package.mjs";

const HELP = {
	description:
		"Publish the first release candidate of each package that is new on npm, in dependency order, and give each a trusted publisher. Without --publish or --trust it only prints the plan. Run it again after a failure: it skips what is done.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{
			description: "The release candidate to publish, such as 1.3.0-rc.0. Required with --publish.",
			flag: "--version <rc>",
		},
		{ description: "Build each new package and publish it with the next tag. Needs npm login.", flag: "--publish" },
		{ description: "Add the release workflow as trusted publisher of each new package. Needs npm 11.15.", flag: "--trust" },
	],
	usage: "node scripts/release/first-publish.mjs [--version <rc>] [--publish | --trust]",
};

const PUBLISH_TAG = "publish:npm";
const PRERELEASE = /^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/u;
const PUBLISHER = { file: "release.yml", repository: "ersanyamarya/gentlemans-stack" };
const PUBLISH_PERMISSION = "createPackage";
const INTERNAL_RANGE = /^workspace:/u;
const JSON_OBJECT = /\{[\s\S]*\}/u;
// npm's minimum for `npm trust`, and the pause it recommends between calls.
const TRUST_NPM = [11, 15];
const PAUSE_MS = 2000;
const EXPIRY_MS = 2 * 24 * 60 * 60 * 1000;

const ROOT = findProjectRoot();

const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, PAUSE_MS);

/** npm with its output captured, for questions whose answer the script reads. */
const ask = (args) => spawnSync("npm", args, { encoding: "utf8", stdio: ["inherit", "pipe", "pipe"] });

/** npm with the terminal, so it can show its two-factor prompts. */
const show = (args, cwd) => spawnSync("npm", args, { cwd, stdio: "inherit" });

const failed = (what, result) => new Error(`${what} failed.\n${result.stderr ?? ""}${result.error?.message ?? ""}`.trimEnd());

/** The versions of a package on npm; none when the name is not there. */
const versionsOnNpm = (name) => {
	const result = ask(["view", name, "versions", "--json", "--prefer-online"]);
	if (result.status !== 0) {
		if (`${result.stdout}${result.stderr}`.includes("E404")) {
			return [];
		}
		throw failed(`npm view ${name}`, result);
	}
	return result.stdout.trim() === "" ? [] : [JSON.parse(result.stdout)].flat();
};

/** Publishable packages, each after the ones it depends on. */
const publishablePackages = () => {
	const packages = new Map(
		[...workspacePackages(ROOT)].filter(([, { dir }]) => {
			const project = join(dir, "project.json");
			return existsSync(project) && JSON.parse(readFileSync(project, "utf8")).tags?.includes(PUBLISH_TAG);
		})
	);
	const ordered = new Map();
	const add = (name, path) => {
		if (ordered.has(name)) {
			return;
		}
		if (path.includes(name)) {
			throw new Error(`These packages depend on each other: ${[...path, name].join(" -> ")}`);
		}
		const { dir, manifest } = packages.get(name);
		const internal = Object.entries({ ...manifest.peerDependencies, ...manifest.dependencies })
			.filter(([dependency, range]) => INTERNAL_RANGE.test(range) && packages.has(dependency))
			.map(([dependency]) => dependency)
			.sort();
		for (const dependency of internal) {
			add(dependency, [...path, name]);
		}
		ordered.set(name, { dir, name });
	};
	for (const name of [...packages.keys()].sort()) {
		add(name, []);
	}
	return [...ordered.values()];
};

const newPackages = () =>
	publishablePackages()
		.map((pkg) => ({ ...pkg, versions: versionsOnNpm(pkg.name) }))
		.filter(({ versions }) => versions.every((version) => PRERELEASE.test(version)));

const printPlan = (packages, version) => {
	console.log(`${packages.length} packages are new on npm, in publishing order:`);
	for (const [index, { dir, name, versions }] of packages.entries()) {
		const done = version && versions.includes(version) ? `  (${version} is already on npm)` : "";
		console.log(`  ${String(index + 1).padStart(2)}. ${name}  ${relative(ROOT, dir)}${done}`);
	}
};

const publish = (packages, version) => {
	if (ask(["whoami"]).status !== 0) {
		throw new Error("npm does not know who you are. Run npm login first.");
	}
	const missing = packages.filter(({ versions }) => !versions.includes(version));
	// Everything is built before the first publish, so a build error stops while nothing is half done.
	const built = missing.map((pkg) => ({ ...pkg, out: buildPackage({ dir: pkg.dir, version }) }));
	for (const [index, { name, out }] of built.entries()) {
		console.log(`\nPublishing ${name}@${version} (${index + 1} of ${built.length})`);
		if (show(["publish", "--access", "public", "--tag", "next"], out).status !== 0) {
			throw new Error(
				`Publishing ${name}@${version} failed, so nothing after it was published. Fix it and run the same command again: it skips what is on npm.`
			);
		}
	}
	console.log(`\nEvery new package is on npm at ${version}.`);
};

/** The trusted publisher of a package as `npm trust list --json` prints it, or undefined. */
const publisherOf = (name) => {
	const args = ["trust", "list", name, "--json"];
	let result = ask(args);
	// npm only prompts for two-factor when its output goes to the terminal, so ask once that way and try again.
	if (result.status !== 0 && `${result.stdout}${result.stderr}`.includes("EOTP")) {
		show(["trust", "list", name]);
		result = ask(args);
	}
	if (result.status !== 0) {
		throw failed(`npm trust list ${name} (at npm's two-factor prompt, choose to skip further prompts for 5 minutes)`, result);
	}
	const found = JSON_OBJECT.exec(result.stdout)?.[0];
	return found === undefined ? undefined : JSON.parse(found);
};

const isOurs = (publisher) =>
	publisher.type === "github" &&
	publisher.file === PUBLISHER.file &&
	publisher.repository === PUBLISHER.repository &&
	publisher.permissions?.includes(PUBLISH_PERMISSION);

const checkTrustPrerequisites = (packages) => {
	const [major, minor] = ask(["--version"]).stdout.trim().split(".").map(Number);
	if (major < TRUST_NPM[0] || (major === TRUST_NPM[0] && minor < TRUST_NPM[1])) {
		throw new Error(`npm trust needs npm ${TRUST_NPM.join(".")} or newer. Run npm install -g npm@^${TRUST_NPM.join(".")}.0.`);
	}
	const unpublished = packages.filter(({ versions }) => versions.length === 0).map(({ name }) => name);
	if (unpublished.length > 0) {
		throw new Error(`Publish these first, npm trust needs the package to exist: ${unpublished.join(", ")}`);
	}
};

const trust = (packages) => {
	checkTrustPrerequisites(packages);
	const started = Date.now();
	let added = 0;
	for (const { name } of packages) {
		const publisher = publisherOf(name);
		pause();
		if (publisher && !isOurs(publisher)) {
			throw new Error(
				`${name} already has another trusted publisher. Remove it with npm trust revoke ${name} --id ${publisher.id}, then run this again.`
			);
		}
		if (publisher) {
			console.log(`${name} already has this publisher`);
			continue;
		}
		const { file, repository } = PUBLISHER;
		const args = ["trust", "github", name, "--repo", repository, "--file", file, "--allow-publish", "--yes"];
		if (show(args).status !== 0) {
			throw new Error(`Adding the trusted publisher of ${name} failed. Run the same command again: it skips what is done.`);
		}
		added += 1;
		pause();
	}
	console.log("\nTrusted publishers:");
	for (const { name } of packages) {
		const publisher = publisherOf(name);
		if (!(publisher && isOurs(publisher))) {
			throw new Error(`${name} does not list the trusted publisher. Run this again.`);
		}
		console.log(`  ${name}  ${publisher.repository}  ${publisher.file}`);
		pause();
	}
	const deadline = new Date(started + EXPIRY_MS).toISOString();
	console.log(
		added === packages.length
			? `\nPush the release tag before ${deadline}: a publisher that has not published by then expires.`
			: `\nPush the release tag within 2 days of when the first publisher was added (for those added now: before ${deadline}). An expired one must be revoked and added again.`
	);
};

const main = () => {
	const args = process.argv.slice(2);
	if (isHelpRequested(args)) {
		printHelp(HELP);
		return;
	}
	const { values } = parseArgs({
		options: { publish: { type: "boolean" }, trust: { type: "boolean" }, version: { type: "string" } },
	});
	if (values.publish && values.trust) {
		throw new Error("Use --publish or --trust, not both.");
	}
	if (values.publish && !values.version) {
		throw new Error("--publish needs --version, such as --version 1.3.0-rc.0.");
	}
	if (values.version && !PRERELEASE.test(values.version)) {
		throw new Error(
			`"${values.version}" is not a release candidate such as 1.3.0-rc.0. The release tag publishes the real version.`
		);
	}
	const packages = newPackages();
	printPlan(packages, values.version);
	if (values.publish) {
		publish(packages, values.version);
	} else if (values.trust) {
		trust(packages);
	} else {
		console.log("\nNothing was published. Add --publish or --trust to act.");
	}
};

main();
