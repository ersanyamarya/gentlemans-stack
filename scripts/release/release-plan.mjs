/**
 * Check that a release tag is ready to publish and say which packages it publishes.
 *
 * Every publishable package (an Nx project tagged `publish:npm`) and the root `package.json` must carry the tag's version, and
 * the root `CHANGELOG.md` must have an entry for it. A package is published when its own `CHANGELOG.md` has an entry for that
 * version. A package with an entry must not depend on one without (the versions `nx-plugin` writes count too), unless
 * `--registry` finds that version on npm. Files are read from the git tag, not from the working tree.
 *
 * Used by: the pre-push hook (`--from-push`) and the Release workflow.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { parseArgs } from "node:util";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Check that a release tag is ready to publish and say which packages it publishes. Every publishable package (an Nx project tagged publish:npm) and the root package.json must carry the tag's version, and the root CHANGELOG.md must have an entry for it. A package is published when its own CHANGELOG.md has an entry for that version. A published package must not depend on a version that will not be on npm. Files are read from the git tag, not the working tree.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Read the refs git passes to a pre-push hook on stdin and check each pushed v* tag.", flag: "--from-push" },
		{ description: "Print the plan as JSON (one tag only).", flag: "--json" },
		{ description: "Print the root CHANGELOG.md entry for the tag: the text of the GitHub release page.", flag: "--notes" },
		{ description: "Read the files from this git ref, not from the tag: a dry run before tagging.", flag: "--ref <ref>" },
		{ description: "Skip packages whose version is already on npm (needs network).", flag: "--registry" },
	],
	usage:
		"node scripts/release/release-plan.mjs <v-tag> [--ref <ref>] [--registry] [--json]  |  node scripts/release/release-plan.mjs <v-tag> --notes  |  node scripts/release/release-plan.mjs --from-push",
};

const PUBLISH_TAG = "publish:npm";
const RELEASE_TAG = /^v(?<version>\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/u;
const PROJECT_FILE = /(?:^|\/)project\.json$/u;
const ZERO_SHA = /^0+$/u;
const INTERNAL_RANGE = /^workspace:/u;
const QUOTES = /["']/gu;
const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/gu;

const git = (gitArgs) =>
	execFileSync("git", gitArgs, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });

/** A file as it is at `ref`, or undefined when it is not there. */
const readAt = (ref, file) => {
	try {
		return git(["show", `${ref}:${file}`]);
	} catch {
		// A file that is not at the ref is a normal answer here, not an error.
	}
};

const inDir = (dir, file) => (dir === "." ? file : `${dir}/${file}`);

/** Whether `line` is the `## 1.2.3` or `## [1.2.3]` heading of `version`. */
const isHeading = (line, version) =>
	new RegExp(`^##\\s+\\[?${version.replace(REGEX_SPECIALS, "\\$&")}\\]?(?:\\s|$)`, "u").test(line);

const hasEntry = (changelog, version) => changelog?.split("\n").some((line) => isHeading(line, version)) === true;

/** The lines of the `version` entry, from after its heading to the next `## ` heading. */
const releaseNotes = (ref, version) => {
	const lines = (readAt(ref, "CHANGELOG.md") ?? "").split("\n");
	const start = lines.findIndex((line) => isHeading(line, version));
	if (start === -1) {
		throw new Error(`CHANGELOG.md has no entry for ${version} at ${ref}.`);
	}
	const body = lines.slice(start + 1);
	const end = body.findIndex((line) => line.startsWith("## "));
	const notes = body
		.slice(0, end === -1 ? body.length : end)
		.join("\n")
		.trim();
	if (notes === "") {
		throw new Error(`The CHANGELOG.md entry for ${version} is empty, so the release page would be blank.`);
	}
	return notes;
};

/** Every Nx project tagged publish:npm at `ref`, with its package.json name and version and its CHANGELOG.md text. */
const publishablePackages = (ref) =>
	git(["ls-tree", "-r", "--full-tree", "--name-only", ref])
		.split("\n")
		.filter((file) => PROJECT_FILE.test(file))
		.flatMap((file) => {
			const project = JSON.parse(readAt(ref, file));
			if (!project.tags?.includes(PUBLISH_TAG)) {
				return [];
			}
			const dir = posix.dirname(file);
			const manifest = readAt(ref, inDir(dir, "package.json"));
			if (manifest === undefined) {
				throw new Error(`${file} has the ${PUBLISH_TAG} tag, but ${inDir(dir, "package.json")} does not exist at ${ref}.`);
			}
			const { dependencies, generators, name, peerDependencies, version } = JSON.parse(manifest);
			const internal = Object.entries({ ...peerDependencies, ...dependencies })
				.filter(([, range]) => INTERNAL_RANGE.test(range))
				.map(([dependency]) => dependency);
			return [
				{ changelog: readAt(ref, inDir(dir, "CHANGELOG.md")), dir, generators, internal, name, project: project.name, version },
			];
		});

const isOnNpm = (name, version) => {
	try {
		const shown = execFileSync("npm", ["view", `${name}@${version}`, "version"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
		return shown.trim() === version;
	} catch (error) {
		if (String(error.stderr).includes("E404")) {
			return false;
		}
		throw error;
	}
};

/**
 * The packages a generator plugin names in quotes under its `generators/` folder. It writes them into new projects at its own
 * version, so they are dependencies of it, although its package.json does not list them.
 */
const writtenByGenerators = (ref, dir, names) => {
	const scopes = [...new Set(names.map((name) => name.split("/")[0]))].join("|");
	try {
		return git([
			"grep",
			"-ohE",
			`["'](${scopes})/[a-z0-9-]+["']`,
			ref,
			"--",
			`:(top)${inDir(dir, "generators")}`,
			":(exclude)*.spec.js",
			":(exclude)*test-helper.js",
		])
			.split("\n")
			.map((line) => line.replace(QUOTES, ""));
	} catch (error) {
		// git grep exits 1 when nothing matches.
		if (error.status === 1) {
			return [];
		}
		throw error;
	}
};

/** A problem for each package that would be published with a dependency on a version that will not be on npm. */
const missingDependencies = ({ packages, ref, registry, version, withEntry }) => {
	const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
	const names = [...byName.keys()];
	return withEntry.flatMap((pkg) => {
		const written = pkg.generators ? writtenByGenerators(ref, pkg.dir, names) : [];
		return [...new Set([...pkg.internal, ...written])]
			.sort()
			.filter((name) => name !== pkg.name && byName.has(name) && !withEntry.includes(byName.get(name)))
			.filter((name) => !(registry && isOnNpm(name, version)))
			.map(
				(name) =>
					`${pkg.name} depends on ${name}, which has no CHANGELOG.md entry for ${version} and is not known to be on npm, so it could not be installed.`
			);
	});
};

const planRelease = ({ ref, registry, tag }) => {
	const match = RELEASE_TAG.exec(tag);
	if (!match) {
		const problems = [`"${tag}" is not a release tag. Use v<major>.<minor>.<patch>, such as v1.2.0.`];
		return { problems, ref, selected: [], skipped: [], tag, version: null };
	}
	const { version } = match.groups;
	const problems = [];
	const rootManifest = readAt(ref, "package.json");
	const rootVersion = rootManifest === undefined ? undefined : JSON.parse(rootManifest).version;
	if (rootVersion !== version) {
		problems.push(`package.json is at ${rootVersion ?? "no version"}, the tag is ${version}. Run pnpm bump.`);
	}
	if (!hasEntry(readAt(ref, "CHANGELOG.md"), version)) {
		problems.push(`CHANGELOG.md has no entry for ${version}: the release page is written from it.`);
	}
	const packages = publishablePackages(ref);
	if (packages.length === 0) {
		problems.push(`No project has the ${PUBLISH_TAG} tag, so there is nothing to publish.`);
	}
	for (const { dir, name, version: packageVersion } of packages.filter((pkg) => pkg.version !== version)) {
		problems.push(`${name} (${dir}/package.json) is at ${packageVersion}, the tag is ${version}. Run pnpm bump.`);
	}
	const withEntry = packages.filter((pkg) => hasEntry(pkg.changelog, version));
	if (packages.length > 0 && withEntry.length === 0) {
		problems.push(`No publishable package has a CHANGELOG.md entry for ${version}, so nothing would be published.`);
	}
	const skipped = packages
		.filter((pkg) => !withEntry.includes(pkg))
		.map(({ name }) => ({ name, reason: `no CHANGELOG.md entry for ${version}` }));
	problems.push(...missingDependencies({ packages, ref, registry, version, withEntry }));
	const selected = [];
	for (const pkg of withEntry) {
		if (registry && isOnNpm(pkg.name, version)) {
			skipped.push({ name: pkg.name, reason: `${version} is already on npm` });
		} else {
			selected.push({ dir: pkg.dir, name: pkg.name, project: pkg.project });
		}
	}
	return { problems, ref, selected, skipped, tag, version };
};

const report = ({ problems, ref, selected, skipped, tag }) => {
	console.log(`Release ${tag} (files read from ${ref})`);
	for (const { dir, name } of selected) {
		console.log(`  publish  ${name}  ${dir}`);
	}
	for (const { name, reason } of skipped) {
		console.log(`  skip     ${name}  ${reason}`);
	}
	for (const problem of problems) {
		console.error(`  problem  ${problem}`);
	}
};

/** The v* tags in the lines a pre-push hook gets on stdin: `<local ref> <local sha> <remote ref> <remote sha>`. */
const pushedTags = (stdin) =>
	stdin
		.split("\n")
		.map((line) => line.split(" "))
		.filter(([localRef, localSha]) => localRef?.startsWith("refs/tags/v") && !ZERO_SHA.test(localSha))
		.map(([localRef]) => localRef.slice("refs/tags/".length));

const args = process.argv.slice(2);
if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}
const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: {
		"from-push": { type: "boolean" },
		json: { type: "boolean" },
		notes: { type: "boolean" },
		ref: { type: "string" },
		registry: { type: "boolean" },
	},
});
const badUsage = values["from-push"]
	? positionals.length > 0 || values.json || values.notes
	: positionals.length !== 1 || (values.json && values.notes);
if (badUsage) {
	throw new Error(`Usage: ${HELP.usage}`);
}
if (values["from-push"] && process.stdin.isTTY) {
	throw new Error(
		"--from-push reads the refs git passes to a pre-push hook on stdin, so it waits forever in a terminal. To check a tag by hand, run: node scripts/release/release-plan.mjs <v-tag> [--ref HEAD]"
	);
}
if (values.notes) {
	const match = RELEASE_TAG.exec(positionals[0]);
	if (!match) {
		throw new Error(`"${positionals[0]}" is not a release tag. Use v<major>.<minor>.<patch>, such as v1.2.0.`);
	}
	console.log(releaseNotes(values.ref ?? `refs/tags/${positionals[0]}`, match.groups.version));
	process.exit(0);
}
const tags = values["from-push"] ? pushedTags(readFileSync(0, "utf8")) : positionals;
const plans = tags.map((tag) => planRelease({ ref: values.ref ?? `refs/tags/${tag}`, registry: values.registry === true, tag }));
if (values.json) {
	console.log(JSON.stringify(plans[0], null, 2));
} else {
	for (const plan of plans) {
		report(plan);
	}
}
if (plans.some(({ problems }) => problems.length > 0)) {
	process.exitCode = 1;
}
