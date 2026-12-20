/**
 * Measures the gzip size of built files against budgets: `measureBudgets` and `formatRows`.
 *
 * Used by: `checks/check-bundle-size.mjs`.
 */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const BYTES_PER_KB = 1024;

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
