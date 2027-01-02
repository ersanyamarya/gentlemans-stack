/**
 * A copy of the stack publishes nothing to npm, so the release workflow, its scripts, the pre-push tag check and their docs go.
 * The published packages themselves are swapped for the ones on npm by `packages.mjs`.
 *
 * Used by: `scripts/project/init-project.mjs`.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** Only the stack releases to npm: nothing else in a copy runs these. */
const RELEASE_FILES = [
	".github/workflows/release.yml",
	// The local registry of the release rehearsal.
	".verdaccio/config.yml",
	"scripts/release/first-publish.mjs",
	"scripts/release/first-publish.test.mjs",
	"scripts/release/release-check.mjs",
	"scripts/release/release-check.test.mjs",
	"scripts/release/release-check-lib.mjs",
	"scripts/release/release-plan.mjs",
	"scripts/release/release-plan.test.mjs",
	"scripts/release/release-record.mjs",
	"scripts/release/wait-for-tarballs.mjs",
	"scripts/release/wait-for-tarballs.test.mjs",
];

/** Where the hooks, docs and diagrams describe the release, as [file, pattern, replacement]. */
const RELEASE_TEXT = [
	[".gitignore", /^\n# pnpm release:check[^\n]*\n\.release-check\.json\n/mu, ""],
	["AGENTS.md", /^pnpm release:check [^\n]*\n/mu, ""],
	["lefthook.yml", /^ +# [^\n]*v\* tag[^\n]*\n +- name: release tag\n(?: {6}[^\n]*\n)+/mu, ""],
	["AGENTS.md", /^node scripts\/release\/release-plan\.mjs [^\n]*\n/mu, ""],
	["AGENTS.md", /Pre-push runs `scripts\/release\/release-plan\.mjs[\s\S]*?then `pnpm verify`/u, "Pre-push runs `pnpm verify`"],
	["README.md", "release/ (version bump, release plan)", "release/ (version bump)"],
	["docs/backlog.md", /^- \*\*Check release readiness on pull requests\.\*\*[^\n]*\n(?: {2}[^\n]*\n)+/mu, ""],
	["docs/ci-cd.md", "a version tag publishes the npm package, and", "and"],
	["docs/ci-cd.md", /^4\. \*\*On a `v\*` tag\*\*[^\n]*\n5\./mu, "4."],
	["docs/ci-cd.md", /^\| `release\.yml` \|[^\n]*\n/mu, ""],
	["docs/ci-cd.md", /^### Releasing\n[\s\S]*?(?=^### )/mu, ""],
	["docs/git-hooks.md", "git push checks a release tag, runs", "git push runs"],
	["docs/git-hooks.md", /^\| `release tag` \|[^\n]*\n/mu, ""],
	["docs/git-hooks.md", " and `scripts/release/release-plan.mjs` hold", " holds"],
	["docs/diagrams/change-path.svg", "a version tag publishes the npm package, and", "and"],
	["docs/diagrams/change-path.svg", /^\t<path [^\n]*H544 [^\n]*\n/mu, ""],
	["docs/diagrams/change-path.svg", /^\t<rect class="mask"[^\n]*x="544"[^\n]*\n\t<text [^\n]*tag v\*<\/text>\n/mu, ""],
	["docs/diagrams/change-path.svg", /^\t<rect [^\n]*x="456" y="240"[^\n]*\n(?:\t<text [^\n]*\n){2}/mu, ""],
	["docs/diagrams/git-hooks.svg", "it checks any release tag, runs", "it runs"],
	["docs/diagrams/git-hooks.svg", /^\t<rect [^\n]*x="200" y="192"[^\n]*\n(?:\t<text [^\n]*\n){3}/mu, ""],
	["docs/diagrams/git-hooks.svg", /^\t<path [^\n]*M696 232[^\n]*\n/mu, ""],
];

// With the "Release tag" box gone, the rest of the pre-push row moves one column left.
const HOOK_COLUMN = 176;
const PRE_PUSH_ROW = /^\t<(?:rect|text) [^\n]* y="(?:192|220|240|256)"[^\n]*$/gmu;
const COLUMN_X = / x="(?<x>\d+)"/u;
const closeGap = (svg) =>
	svg.replace(PRE_PUSH_ROW, (line) =>
		line.replace(COLUMN_X, (hit, x) => (Number(x) < HOOK_COLUMN * 2 ? hit : ` x="${Number(x) - HOOK_COLUMN}"`))
	);

export const RELEASE_DEPENDENCIES = ["verdaccio"];

/** The `release:check` script, and the root project, which exists only for the `local-registry` target. */
const dropLocalRegistry = (file) => {
	if (!existsSync(file)) {
		return;
	}
	const { nx, scripts, ...manifest } = readJson(file);
	const { "release:check": check, ...kept } = scripts ?? {};
	const registry = nx?.targets?.["local-registry"];
	if (check || registry) {
		const next = { ...manifest, ...(scripts && { scripts: kept }), ...(!registry && nx && { nx }) };
		writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
	}
};

/** Remove the release workflow and its rehearsal, their scripts, the pre-push tag check and what the docs say about them. */
export const removeReleaseFlow = (root) => {
	for (const file of RELEASE_FILES) {
		rmSync(join(root, file), { force: true });
	}
	for (const [path, from, to] of RELEASE_TEXT) {
		const file = join(root, path);
		if (existsSync(file)) {
			writeFileSync(file, readFileSync(file, "utf8").replace(from, to));
		}
	}
	dropLocalRegistry(join(root, "package.json"));
	rmSync(join(root, ".verdaccio"), { force: true, recursive: true });
	const diagram = join(root, "docs/diagrams/git-hooks.svg");
	if (existsSync(diagram)) {
		writeFileSync(diagram, closeGap(readFileSync(diagram, "utf8")));
	}
};
