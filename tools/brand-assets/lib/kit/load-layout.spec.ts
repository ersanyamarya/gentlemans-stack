import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

/**
 * The loader runs in a child Node process. Vitest would transform a `.tsx` or `enum` file itself and hide the errors a real
 * `brand-assets` run hits, so the cases run under Node's own module loader.
 */
const LOADER = path.join(import.meta.dirname, "load-layout.ts");
// biome-ignore lint/suspicious/noTemplateCurlyInString: the text of a layout file, not a template
const LAYOUT = "export default ({ data }) => `<p>${data.text}</p>`;\n";

const folders: string[] = [];
afterEach(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { force: true, recursive: true });
	}
});

const project = (files: Readonly<Record<string, string>>): string => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kit-layout-"));
	folders.push(dir);
	for (const [name, text] of Object.entries(files)) {
		fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
		fs.writeFileSync(path.join(dir, name), text);
	}
	return dir;
};

type Outcome = { readonly html?: string; readonly message?: string };

/** Loads `module` from `dir` under Node and calls the layout with `{ data: { text: "hi" } }`. */
const load = (dir: string, module: string): Outcome => {
	const script = `import { loadLayout } from ${JSON.stringify(LOADER)};
try {
	const layout = await loadLayout({ dir: ${JSON.stringify(dir)}, file: "card.png", module: ${JSON.stringify(module)} });
	console.log(JSON.stringify({ html: layout({ data: { text: "hi" } }) }));
} catch (error) {
	console.log(JSON.stringify({ message: error.message }));
}`;
	const run = spawnSync(process.execPath, ["--input-type=module", "--eval", script], { encoding: "utf8" });
	if (run.status !== 0) {
		throw new Error(`the child process failed: ${run.stderr}`);
	}
	return JSON.parse(run.stdout) as Outcome;
};

describe("loadLayout", () => {
	it("loads a .mjs layout", () => {
		expect(load(project({ "a.mjs": LAYOUT }), "./a.mjs").html).toBe("<p>hi</p>");
	});

	it("loads a .js layout in a project of type module", () => {
		const dir = project({ "a.js": LAYOUT, "package.json": '{"type":"module"}' });
		expect(load(dir, "a.js").html).toBe("<p>hi</p>");
	});

	it("loads a .ts layout with erasable types and an import with its extension", () => {
		const dir = project({
			"a.ts":
				'import { wrap } from "./wrap.ts";\nexport default ({ data }: { data: { text: string } }): string => wrap(data.text);\n',
			// biome-ignore lint/suspicious/noTemplateCurlyInString: the text of a layout file, not a template
			"wrap.ts": "export const wrap = (text: string): string => `<p>${text}</p>`;\n",
		});
		expect(load(dir, "./a.ts").html).toBe("<p>hi</p>");
	});

	it("resolves the module against dir, and accepts an absolute path", () => {
		const dir = project({ "sub/a.mjs": LAYOUT });
		expect(load(dir, "sub/a.mjs").html).toBe("<p>hi</p>");
		expect(load(project({}), path.join(dir, "sub/a.mjs")).html).toBe("<p>hi</p>");
	});

	it("explains a .tsx layout", () => {
		const { message } = load(project({ "a.tsx": "export default () => <p />;\n" }), "./a.tsx");
		expect(message).toContain("Card card.png: cannot load the layout");
		expect(message).toContain("(ERR_UNKNOWN_FILE_EXTENSION)");
		expect(message).toContain("renderToStaticMarkup");
	});

	it("explains TypeScript syntax Node cannot strip", () => {
		const { message } = load(project({ "a.ts": "enum Mode { A }\nexport default () => String(Mode.A);\n" }), "./a.ts");
		expect(message).toContain("(ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX)");
		expect(message).toContain("erasable syntax");
	});

	it("explains a .ts file under node_modules", () => {
		const { message } = load(project({ "node_modules/layouts/a.ts": "export default () => '';\n" }), "node_modules/layouts/a.ts");
		expect(message).toContain("(ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING)");
		expect(message).toContain("Compile the layout to .js");
	});

	it("explains a missing file and a missing import", () => {
		expect(load(project({}), "./nope.mjs").message).toContain("(ERR_MODULE_NOT_FOUND)");
		const dir = project({ "a.mjs": 'import { x } from "./helper";\nexport default () => x;\n' });
		expect(load(dir, "./a.mjs").message).toContain("explicit file extensions");
	});

	it("rejects a default export that is not a function, and a missing one", () => {
		expect(load(project({ "a.mjs": "export default 42;\n" }), "./a.mjs").message).toContain("default export of type number");
		expect(load(project({ "a.mjs": "export const layout = () => '';\n" }), "./a.mjs").message).toContain("no default export");
	});
});
