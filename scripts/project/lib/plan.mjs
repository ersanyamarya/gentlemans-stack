/**
 * The building blocks of a removal list (`identity.mjs`, `product.mjs`, `example.mjs`) and the one function that applies it:
 * `paths` to delete, `edits` to make, `files` to write. A listed path or text that is missing fails the run, so a list cannot
 * go stale.
 *
 * Used by: the removal lists, and `init-project.mjs` through them.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const HEADING_LINE = /^(?<hashes>#{1,6}) /u;
const REGEX_CHARS = /[.*+?^${}()|[\]\\]/gu;

export const escapeRegex = (value) => value.replace(REGEX_CHARS, "\\$&");

/** Removes the heading that starts with `heading` and everything under it. */
export const dropSection = (heading) => (content) => {
	const rows = content.split("\n");
	const start = rows.findIndex((row) => row.startsWith(heading));
	if (start === -1) {
		return content;
	}
	const level = HEADING_LINE.exec(rows[start])?.[1].length ?? 1;
	let end = start + 1;
	let fenced = false;
	for (; end < rows.length; end += 1) {
		// A `#` inside a code block is a shell comment, not a heading.
		fenced = rows[end].startsWith("```") ? !fenced : fenced;
		const depth = fenced ? undefined : HEADING_LINE.exec(rows[end])?.[1].length;
		if (depth !== undefined && depth <= level) {
			break;
		}
	}
	return [...rows.slice(0, start), ...rows.slice(end)].join("\n");
};

/** Replaces the first match, or every match of a global pattern. */
export const text = (file, from, to) => ({ file, from, to });
/** Removes the first line that starts with `prefix`. */
export const line = (file, prefix) => text(file, new RegExp(`^${escapeRegex(prefix)}.*\\n`, "mu"), "");
/** Removes every line a global pattern matches. */
export const lines = (file, pattern) => text(file, pattern, "");
/** Removes a list item and its indented continuation lines. */
export const bullet = (file, prefix) => text(file, new RegExp(`^${escapeRegex(prefix)}.*\\n(?: {2}.*\\n)*`, "mu"), "");
export const section = (file, heading) => text(file, heading, dropSection(heading));

export const mergePlans = (...plans) => ({
	candidates: plans.flatMap((plan) => plan.candidates),
	edits: plans.flatMap((plan) => plan.edits),
	files: Object.assign({}, ...plans.map((plan) => plan.files)),
	paths: [...new Set(plans.flatMap((plan) => plan.paths))],
});

/** `to` is a replacement, or a function of the whole file when `from` only proves the text is there. */
const applyEdit = (content, { from, to }) => {
	if (typeof to === "function") {
		return content.includes(from) ? to(content) : content;
	}
	return content.replace(from, to);
};

/**
 * Deletes, edits and writes what `plan` lists under `root`. Everything is checked before anything is written, so a stale
 * entry leaves the tree as it was. With `write: false` it only checks.
 */
export const applyPlan = ({ plan, root, write = true }) => {
	const missing = plan.paths.filter((path) => !existsSync(join(root, path))).map((path) => `no ${path}`);
	const contents = new Map();
	for (const edit of plan.edits) {
		if (!existsSync(join(root, edit.file))) {
			missing.push(`no ${edit.file}`);
			continue;
		}
		const before = contents.get(edit.file) ?? readFileSync(join(root, edit.file), "utf8");
		const after = applyEdit(before, edit);
		if (after === before) {
			missing.push(`${edit.file} has no ${edit.from}`);
		}
		contents.set(edit.file, after);
	}
	if (missing.length > 0) {
		throw new Error(`A removal list is stale (scripts/project/lib/{identity,product,example}.mjs):\n  ${missing.join("\n  ")}`);
	}
	const files = Object.entries(plan.files ?? {});
	if (write) {
		for (const [file, content] of contents) {
			writeFileSync(join(root, file), content);
		}
		for (const path of plan.paths) {
			rmSync(join(root, path), { force: true, recursive: true });
		}
		for (const [file, content] of files) {
			mkdirSync(dirname(join(root, file)), { recursive: true });
			writeFileSync(join(root, file), content);
		}
	}
	return { deleted: plan.paths, edited: [...contents.keys()] };
};
