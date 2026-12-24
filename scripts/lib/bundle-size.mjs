/**
 * Checks built files: gzip size against budgets (`measureBudgets`, `formatRows`) and chunks that import each other
 * (`findImportCycles`).
 *
 * Used by: `checks/check-bundle-size.mjs`.
 */
import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

const BYTES_PER_KB = 1024;
// A static import or re-export of a sibling chunk, minified or not. A dynamic `import(` is not one: it runs later.
const STATIC_IMPORT = /(?:\bfrom|\bimport)\s*["'`](?<path>\.\.?\/[^"'`]+\.m?js)["'`]/gu;

const gzipBytes = (file) => gzipSync(readFileSync(file)).length;

/**
 * Measures each budget of a budget file against the files under `dir`.
 * A budget is { glob, maxGzipKb, name, scope? }. `scope: "each"` checks the largest matching file; the default,
 * "total", checks their sum.
 * Returns one row per measured thing: { actualKb, maxKb, name, ok }.
 */
export const measureBudgets = ({ budgets, dir }) => {
	const rows = [];
	for (const budget of budgets) {
		const files = globSync(budget.glob, { cwd: dir });
		if (files.length === 0) {
			throw new Error(`Budget "${budget.name}" matches no file under ${dir} (glob ${budget.glob}).`);
		}
		const sizes = files.map((file) => ({ bytes: gzipBytes(join(dir, file)), file }));
		const largest = sizes.reduce((max, size) => (size.bytes > max.bytes ? size : max));
		const measured =
			budget.scope === "each"
				? [{ bytes: largest.bytes, name: `${budget.name}, largest file ${largest.file}` }]
				: [{ bytes: sizes.reduce((sum, { bytes }) => sum + bytes, 0), name: budget.name }];
		for (const { bytes, name } of measured) {
			const actualKb = bytes / BYTES_PER_KB;
			rows.push({ actualKb, maxKb: budget.maxGzipKb, name, ok: actualKb <= budget.maxGzipKb });
		}
	}
	return rows;
};

export const formatRows = (rows) =>
	rows
		.map((row) => `${row.ok ? "ok  " : "FAIL"} ${row.name}: ${row.actualKb.toFixed(1)} KB gzip (budget ${row.maxKb} KB)`)
		.join("\n");

/**
 * Chunks under `dir` that import each other, as `a.js -> b.js -> a.js`. One chunk then runs before the other has defined
 * what it needs, and the page can fail to start although the build succeeded.
 */
export const findImportCycles = (dir) => {
	const graph = new Map(
		globSync("**/*.{js,mjs}", { cwd: dir }).map((file) => [
			file,
			[...readFileSync(join(dir, file), "utf8").matchAll(STATIC_IMPORT)].map((match) => join(dirname(file), match.groups.path)),
		])
	);
	const done = new Set();
	const path = [];
	const cycles = [];
	const visit = (file) => {
		if (path.includes(file)) {
			cycles.push([...path.slice(path.indexOf(file)), file].join(" -> "));
			return;
		}
		if (done.has(file)) {
			return;
		}
		path.push(file);
		for (const next of graph.get(file) ?? []) {
			visit(next);
		}
		path.pop();
		done.add(file);
	};
	for (const file of graph.keys()) {
		visit(file);
	}
	return cycles;
};
