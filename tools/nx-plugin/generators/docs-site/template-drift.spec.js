const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describe, it } = require("node:test");

const TEMPLATE_SUFFIX = /\.template$/u;
// require.resolve, not __dirname: the lint fixer rewrites __dirname to import.meta.dirname, which a CommonJS spec cannot use.
const HERE = path.dirname(require.resolve("./generator.js"));
const TEMPLATES = path.join(HERE, "files/app");
const APP = path.join(HERE, "../../../../apps/docs");

// Templates that legitimately differ from apps/docs: placeholders for the site's name, domain and repo, a trimmed
// landing page, and a generated route tree. Everything else with a twin in apps/docs must stay byte-identical, so a fix
// made in one place cannot be forgotten in the other. Add a file here only with a reason.
const DIFFERS = new Map([
	["README.md", "site name and commands"],
	["public/favicon.svg", "the site's own mark"],
	["source.config.ts", "optional reference collection and site-specific lists"],
	["src/lib/collections.spec.ts", "no reference collection"],
	["src/lib/collections.ts", "no reference collection; the page list and docs folder are generated"],
	["src/lib/remark-repo-links.ts", "GitHub URLs are optional in a generated site, and images are bundled from the repo"],
	["src/lib/remark-repo-links.spec.ts", "follows remark-repo-links.ts"],
	["src/lib/source.ts", "no reference collection"],
	["src/routeTree.gen.ts", "generated; the route set differs"],
	["src/routes/__root.tsx", "site name and meta"],
	["src/routes/docs/$.tsx", "no reference collection, site title in the nav"],
	["src/routes/index.tsx", "a trimmed landing page"],
	["src/styles/app.css", "no landing page styles"],
	["vite.config.mts", "site-specific plugins and paths"],
]);

const templateFiles = (dir, base = dir) =>
	fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			return templateFiles(full, base);
		}
		return entry.name.endsWith(".template") ? [path.relative(base, full).replace(TEMPLATE_SUFFIX, "")] : [];
	});

// A project that synced the generators but has no docs site has nothing to compare against.
const HAS_APP = fs.existsSync(APP);

describe("docs-site templates against apps/docs", { skip: HAS_APP ? false : "apps/docs does not exist in this project" }, () => {
	const twins = templateFiles(TEMPLATES).filter((file) => fs.existsSync(path.join(APP, file)));

	it("finds the shared files", () => {
		assert.ok(twins.length > 5, "expected several templates with a twin in apps/docs");
	});

	for (const file of twins.filter((f) => !DIFFERS.has(f))) {
		it(`${file} matches apps/docs`, () => {
			const template = fs.readFileSync(path.join(TEMPLATES, `${file}.template`), "utf8");
			const app = fs.readFileSync(path.join(APP, file), "utf8");
			assert.equal(template, app, `${file} changed in one place only: update the template and apps/docs together`);
		});
	}

	it("lists only files that still exist", () => {
		for (const file of DIFFERS.keys()) {
			assert.ok(twins.includes(file), `${file} is in DIFFERS but has no template and twin; remove it`);
		}
	});
});
