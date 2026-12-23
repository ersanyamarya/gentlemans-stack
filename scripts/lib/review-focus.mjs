/**
 * Pure helpers for the review focus report: read a diff and sort what it touches into the things a person should read first.
 *
 * Used by: `scripts/checks/review-focus.mjs`.
 */
const HUNK = /^@@ -\S+ \+(?<start>\d+)(?:,\d+)? @@/u;
const HEADER = /^diff --git a\/.+ b\/(?<file>.+)$/u;

// Only a comment or a call at the start of a line counts, so a sentence or a pattern that mentions one does not.
const SILENCERS = [
	{ label: "lint rule silenced", pattern: /^\s*(?:\{?\/\*|\/\/)\s*biome-ignore/u },
	{ label: "type error silenced", pattern: /^\s*(?:\/\*|\/\/)\s*@ts-(?:ignore|expect-error|nocheck)/u },
	{ label: "mutation check silenced", pattern: /^\s*(?:\/\*|\/\/)\s*Stryker disable/u },
	{ label: "layer or dead-code check silenced", pattern: /^\s*(?:\/\*|\/\/)\s*fallow-ignore/u },
	{ label: "Dart lint silenced", pattern: /^\s*\/\/\s*ignore(?:_for_file)?:/u },
	{ label: "test skipped or focused", pattern: /^\s*(?:describe|it|test)\.(?:only|skip)\b/u },
];
const COVERAGE_CONFIG = /(?:^|\/)vitest\.config\.[mc]?[jt]s$/u;
const TEST_FILE = /(?:\.(?:spec|test)\.[mc]?[jt]sx?|_test\.dart)$/u;
const SOURCE_FILE = /^(?:apps|connectors|domains|libs|models|platforms|services|ui-libs|tools)\/.+\.(?:ts|tsx|dart)$/u;

const AREAS = [
	{
		title: "Checks and pipelines",
		pattern:
			/^(?:\.github\/|scripts\/(?:checks|lib)\/|lefthook\.yml$|biome[^/]*\.jsonc?$|\.fallowrc\.json$|stryker\.config\.mjs$)/u,
	},
	{
		title: "Sign-in, limits and settings",
		pattern: /^(?:libs\/(?:auth|configuration|rate-limit|server-setup)\/|services\/iam-service\/)/u,
	},
	{ title: "Public API and stored data", pattern: /^(?:contracts|models|domains|connectors|platforms)\//u },
	{ title: "AI instructions", pattern: /^(?:AGENTS\.md$|CLAUDE\.md$|\.mcp\.json$|\.claude\/)/u },
	{ title: "Dependencies", pattern: /(?:^|\/)(?:package\.json|pubspec\.yaml|pnpm-workspace\.yaml)$/u },
];

/** The lines a `git diff --unified=0` adds and removes, as `{ added: [{ file, line, text }], removed: [{ file, text }] }`. */
export const parseDiff = (diff) => {
	const added = [];
	const removed = [];
	let file;
	let next;
	for (const line of diff.split("\n")) {
		const header = line.match(HEADER)?.groups;
		const hunk = line.match(HUNK)?.groups;
		if (header) {
			({ file } = header);
			next = undefined;
		} else if (hunk) {
			next = Number(hunk.start);
		} else if (next !== undefined && line.startsWith("+")) {
			added.push({ file, line: next, text: line.slice(1) });
			next += 1;
		} else if (next !== undefined && line.startsWith("-")) {
			removed.push({ file, text: line.slice(1) });
		}
	}
	return { added, removed };
};

const loosened = ({ added, deleted, removed }) => {
	const found = added.flatMap(({ file, line, text }) =>
		SILENCERS.filter(({ pattern }) => !file.endsWith(".md") && pattern.test(text)).map(
			({ label }) => `${label}: \`${file}:${line}\``
		)
	);
	const isThreshold = ({ file, text }) => COVERAGE_CONFIG.test(file) && text.includes("thresholds");
	for (const before of removed.filter(isThreshold)) {
		const after = added.find((change) => change.file === before.file && isThreshold(change));
		found.push(`coverage minimum ${after ? "changed" : "removed"}: \`${before.file}\``);
	}
	return [...found, ...deleted.filter((file) => TEST_FILE.test(file)).map((file) => `test file deleted: \`${file}\``)];
};

/** The report as Markdown. `files` is every changed path, deleted ones included. */
export const buildReport = ({ added, deleted, files, removed }) => {
	const sections = [{ items: loosened({ added, deleted, removed }), title: "A check was loosened. Ask why." }];
	for (const { pattern, title } of AREAS) {
		sections.push({ items: files.filter((file) => pattern.test(file)).map((file) => `\`${file}\``), title });
	}
	const source = files.filter((file) => SOURCE_FILE.test(file) && !deleted.includes(file));
	const tests = source.filter((file) => TEST_FILE.test(file));
	if (tests.length === 0 && source.length > 0) {
		sections.push({ items: [`${source.length} source file(s) changed and no test file did.`], title: "Tests" });
	}
	const body = sections
		.filter(({ items }) => items.length > 0)
		.map(({ items, title }) => `### ${title}\n\n${items.map((item) => `- ${item}`).join("\n")}`);
	const summary = `${files.length} file(s) changed, ${added.length} line(s) added, ${removed.length} removed.`;
	return ["## Review focus", summary, ...(body.length > 0 ? body : ["Nothing on the watch list."])].join("\n\n");
};
