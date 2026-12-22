/**
 * Loading a project's own layout: a module whose default export is a {@link Layout}. It runs as code in the project, like any
 * script in it. Node loads `.mjs`, `.js` and `.ts` files (type stripping, so erasable syntax only); the errors say which of the
 * known limits a failed load hit.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Layout } from "../kit.ts";

/** What to do about each Node error code a layout module can fail with. */
const HINTS: Readonly<Record<string, string>> = {
	ERR_MODULE_NOT_FOUND:
		"A file or package it imports was not found. Imports in a layout need explicit file extensions (`./helper.ts`), and packages must be installed.",
	ERR_UNKNOWN_FILE_EXTENSION:
		"Node runs .mjs, .js and .ts layouts, not .tsx or JSX. Build the HTML as a string; with React, return renderToStaticMarkup(createElement(...)).",
	ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING: "Node does not run .ts files under node_modules. Compile the layout to .js.",
	ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX:
		"The file uses TypeScript syntax that Node cannot strip (enum, namespace, parameter properties). Use erasable syntax only.",
};

const codeOf = (error: unknown): string | undefined =>
	typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined;

/**
 * Imports `module` (a path, relative to `dir`) and returns its default export. Fails, naming the card's `file`, the module and
 * Node's error code, when the module cannot be loaded or its default export is not a function.
 */
export const loadLayout = async ({
	dir,
	file,
	module,
}: {
	readonly dir: string;
	readonly file: string;
	readonly module: string;
}): Promise<Layout> => {
	const absolute = path.resolve(dir, module);
	let loaded: { readonly default?: unknown };
	try {
		loaded = await import(pathToFileURL(absolute).href);
	} catch (error) {
		const code = codeOf(error);
		const hint = (code && HINTS[code]) ?? "";
		const reason = error instanceof Error ? error.message : String(error);
		throw new Error(`Card ${file}: cannot load the layout ${absolute}${code ? ` (${code})` : ""}: ${reason} ${hint}`.trimEnd(), {
			cause: error,
		});
	}
	if (typeof loaded.default !== "function") {
		const found = loaded.default === undefined ? "no default export" : `a default export of type ${typeof loaded.default}`;
		throw new Error(`Card ${file}: the layout ${absolute} has ${found}. A layout module's default export must be a function.`);
	}
	return loaded.default as Layout;
};
