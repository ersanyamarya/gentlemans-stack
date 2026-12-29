/**
 * Pure helpers for mutation testing the lines a change touches: read a diff, group its lines by package, and score the result.
 *
 * Used by: `scripts/checks/check-mutations.mjs`.
 */
const HUNK = /^@@ -\S+ \+(?<start>\d+)(?:,(?<count>\d+))? @@/u;
const TARGET = /^\+\+\+ b\/(?<file>.+?)\t?$/u;
const SOURCE = /^(?<root>(?:connectors|domains|libs|models|services)\/[^/]+|platforms\/[^/]+\/[^/]+)\/(?<path>src\/.+\.ts)$/u;
// Composition roots and environment mapping are checked by the e2e run, not by unit tests; the coverage settings skip them too.
const SKIPPED = /\.(?:spec|test|d)\.ts$|^src\/(?:main|migrate)\.ts$|^src\/lib\/config\//u;

/** The lines a `git diff --unified=0` adds or changes, as `[{ end, file, start }]`. Pure deletions have no lines left to mutate. */
export const parseChangedLines = (diff) => {
	const ranges = [];
	let file;
	for (const line of diff.split("\n")) {
		if (line.startsWith("diff --git ")) {
			file = undefined;
			continue;
		}
		// Only the header before the first hunk names the file: an added line may itself start with `++ b/`.
		file ??= line.match(TARGET)?.groups.file;
		const hunk = line.match(HUNK)?.groups;
		const count = Number(hunk?.count ?? 1);
		if (file && hunk && count > 0) {
			const start = Number(hunk.start);
			ranges.push({ end: start + count - 1, file, start });
		}
	}
	return ranges;
};

/** Groups changed lines by package, as Stryker `mutate` patterns relative to it. Files outside the tested layers are left out. */
export const groupByPackage = (ranges) => {
	const packages = new Map();
	for (const { end, file, start } of ranges) {
		const match = file.match(SOURCE)?.groups;
		if (!match || SKIPPED.test(match.path)) {
			continue;
		}
		packages.set(match.root, [...(packages.get(match.root) ?? []), `${match.path}:${start}-${end}`]);
	}
	return packages;
};

/** The mutants of one Stryker JSON report that a test caught, and the ones no test noticed. */
export const readReport = (root, report) => {
	let caught = 0;
	const missed = [];
	for (const [file, { mutants, source }] of Object.entries(report.files)) {
		const lines = source.split("\n");
		for (const { location, mutatorName, replacement, status } of mutants) {
			if (status === "Killed" || status === "Timeout") {
				caught += 1;
			} else if (status === "Survived" || status === "NoCoverage") {
				const { line } = location.start;
				missed.push({
					code: lines[line - 1].trim(),
					covered: status === "Survived",
					line,
					path: `${root}/${file}`,
					replacement: (replacement ?? mutatorName).replace(/\s+/gu, " "),
				});
			}
		}
	}
	return { caught, missed };
};

/**
 * Passes a change whose tests catch at least `minScore` percent of the mutants. Up to `allowedMisses` always pass: some mutants
 * change nothing a test could see, and in a small change one of them would decide the score.
 */
export const judge = ({ allowedMisses, caught, minScore, missed }) => {
	const total = caught + missed.length;
	const score = total === 0 ? 100 : (caught / total) * 100;
	return { ok: missed.length <= allowedMisses || score >= minScore, score, total };
};
