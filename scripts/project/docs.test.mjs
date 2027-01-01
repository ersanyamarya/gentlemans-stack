import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { linkDocsToSite, readTemplates, renderTemplate, SITE_URL } from "./lib/docs.mjs";

const REPO = resolve(dirname(import.meta.filename), "..", "..");
const read = (root, file) => readFileSync(join(root, file), "utf8");
const pages = JSON.parse(read(REPO, "apps/docs/site-pages.json"));
const values = { name: "Acme App", scope: "acme-app", version: "9.9.9", web: "acme-app-web-app" };
const PAGE_LINK = /\{\{site\}\}\/docs\/(?<page>[\w-]+)\//gu;
const NO_VALUE = /nothing/u;
const UNRENDERED = /\{\{|<!--/u;
const RELATIVE_LINK = /\]\((?<target>(?!https?:|mailto:|#)[^)\s#]+)/gu;

const roots = [];
after(() => {
	for (const root of roots) {
		rmSync(root, { force: true, recursive: true });
	}
});
const temporary = () => {
	const root = mkdtempSync(join(tmpdir(), "docs-"));
	roots.push(root);
	return root;
};

describe("the templates of a web project", () => {
	it("point at the address the docs site is built for", () => {
		assert.ok(read(REPO, "apps/docs/src/lib/seo.ts").includes(`SITE_URL = "${SITE_URL}"`));
	});

	it("link only to pages the site has", () => {
		const linked = readTemplates(REPO).flatMap(({ content }) => Array.from(content.matchAll(PAGE_LINK), (m) => `${m[1]}.md`));

		assert.ok(linked.length > 0);
		assert.deepEqual(
			linked.filter((page) => !pages.includes(page)),
			[]
		);
	});

	it("render completely, with the todo example and without it", () => {
		for (const { content, file } of readTemplates(REPO)) {
			for (const dropExample of [false, true]) {
				const text = renderTemplate(content, { dropExample, values });

				assert.doesNotMatch(text, UNRENDERED, file);
				assert.equal(dropExample && text.includes("todo-service"), false, file);
			}
		}
	});

	it("stop on a placeholder without a value", () => {
		assert.throws(() => renderTemplate("{{nothing}}", { dropExample: false, values }), NO_VALUE);
	});
});

describe("linkDocsToSite", () => {
	it("moves links and mentions of the site's pages to the site, and keeps the project's own files", () => {
		const root = temporary();
		const file = "libs/a/README.md";
		mkdirSync(join(root, "libs/a"), { recursive: true });
		writeFileSync(
			join(root, file),
			[
				"[how](../../docs/identity.md#sessions) and docs/identity.md",
				"![d](../../docs/diagrams/x.svg)",
				"[tokens](../../docs/design-tokens.md) docs/design-tokens.md",
				"write it in `docs/learnings.md`; see `docs/learnings.md`",
			].join("\n")
		);

		linkDocsToSite({ files: [file], pages, root });

		assert.equal(
			read(root, file),
			[
				`[how](${SITE_URL}/docs/identity/#sessions) and ${SITE_URL}/docs/identity/`,
				`![d](${SITE_URL}/diagrams/x.svg)`,
				"[tokens](../../docs/design-tokens.md) docs/design-tokens.md",
				`write it in \`docs/learnings.md\`; see \`${SITE_URL}/docs/learnings/\``,
			].join("\n")
		);
	});
});

/** A copy of this repository with `init-project` run on it. */
const made = (args) => {
	const root = temporary();
	const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		cwd: REPO,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(REPO, file)) && lstatSync(join(REPO, file)).isFile());
	for (const file of tracked) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		cpSync(join(REPO, file), join(root, file));
	}
	execFileSync("node", [join(root, "scripts/project/init-project.mjs"), ...args], { stdio: "pipe" });
	return root;
};

/** The relative links of the project's Markdown that lead nowhere. */
const brokenLinks = (root) =>
	execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.md"], {
		cwd: root,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(root, file)))
		.flatMap((file) =>
			Array.from(read(root, file).matchAll(RELATIVE_LINK), (m) => m[1])
				.filter((target) => !existsSync(join(root, dirname(file), target)))
				// Installed with the packages, which this run does not do.
				.filter((target) => !target.includes("node_modules/"))
				.map((target) => `${file} -> ${target}`)
		);

describe("a new app project", () => {
	it("keeps its real Firebase files out of git and gets none of the stack's own notes", () => {
		const root = made(["--yes", "--slug", "acme-app", "--org-id", "com.acme", "--product", "app", "--skip-install"]);

		for (const gone of [
			"CHANGELOG.md",
			"DESIGN.md",
			"PRODUCT.md",
			".trail/learnings",
			"docs/brand/voice.md",
			"docs/capture-tool-plan.md",
			"docs/starter-master-list.md",
			"docs/starter-plan.md",
		]) {
			assert.equal(existsSync(join(root, gone)), false, gone);
		}
		assert.ok(existsSync(join(root, "docs/sync-engine-rules.md")));
		// git's own answer, for the files `firebase-setup` and a plain `flutterfire configure` write.
		const real = [
			"android/app/google-services.json",
			"firebase.json",
			"lib/firebase_options.local.dart",
			"lib/main.local.dart",
			"lib/firebase_options.production.local.dart",
			"lib/main.production.local.dart",
			"ios/Flutter/Firebase.xcconfig",
			"ios/Flutter/Firebase.production.xcconfig",
			"macos/Flutter/Firebase.xcconfig",
			"macos/Flutter/Firebase.production.xcconfig",
			"ios/Runner/GoogleService-Info.plist",
		];
		const app = join(root, "apps/todo-mobile");
		const ignored = execFileSync("git", ["check-ignore", ...real], { cwd: app, encoding: "utf8" });
		assert.deepEqual(ignored.trim().split("\n"), real);
		// The build reads these, so a fresh clone must have them.
		assert.equal(spawnSync("git", ["check-ignore", "-q", "lib/firebase_options.dart"], { cwd: app }).status, 1);
		assert.deepEqual(brokenLinks(root), []);
		// docs-lint fails on a named path that is not there.
		assert.ok(!read(root, "AGENTS.md").includes(".trail/learnings"));
	});
});

describe("a new web project", () => {
	it("has its own documents, no broken links to them and a record of the run", () => {
		const root = made(["--yes", "--slug", "acme-app", "--org-id", "com.acme", "--skip-install", "--drop-example"]);

		for (const gone of [
			"CHANGELOG.md",
			"DESIGN.md",
			"PRODUCT.md",
			".trail/learnings",
			"docs/starter-plan.md",
			"docs/overview.md",
		]) {
			assert.equal(existsSync(join(root, gone)), false, gone);
		}
		assert.ok(read(root, "README.md").startsWith("# Acme App\n"));
		assert.deepEqual(brokenLinks(root), []);
		const config = JSON.parse(read(root, "gentlemans-stack.config.json"));
		assert.deepEqual(config, {
			answers: {
				dropExample: true,
				identity: "better-auth",
				name: "Acme App",
				orgId: "com.acme",
				repo: "none",
				scope: "acme-app",
				signIn: true,
				slug: "acme-app",
				workspaceName: "workspace",
			},
			dockerBuilder: "acme-app-multiarch",
			orgId: "com.acme",
			product: "web",
			stackVersion: JSON.parse(read(REPO, "package.json")).version,
		});
	});
});
