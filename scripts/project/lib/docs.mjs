/**
 * A web project's own documents. The stack's README, rules, docs and history go, short ones are written from
 * `scripts/project/templates/`, and links to the pages that are gone point at the stack's website.
 *
 * Used by: `scripts/project/init-project.mjs`.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { section, text } from "./plan.mjs";

/** The public docs site, built from apps/docs. */
export const SITE_URL = "https://gentlemans-stack.sanyamarya.com";

/** Where each template is written. The names end in `.tmpl`, so no tool of the stack reads them as documents. */
export const TEMPLATES = {
	"agents.md.tmpl": "AGENTS.md",
	"brand.md.tmpl": "docs/brand/README.md",
	"claude.md.tmpl": "CLAUDE.md",
	"docs.md.tmpl": "docs/README.md",
	"learnings.md.tmpl": "docs/learnings.md",
	"readme.md.tmpl": "README.md",
	"security.md.tmpl": "SECURITY.md",
};

/** The stack's own product, history and rules. */
const ROOT_FILES = [
	".trail/learnings",
	"AGENTS.md",
	"CHANGELOG.md",
	"CLAUDE.md",
	"DESIGN.md",
	"PRODUCT.md",
	"README.md",
	"SECURITY.md",
];
/** What stays in docs/: the logo sources and the token page. `scripts.md` goes with the scripts, in `scripts.mjs`. */
const KEPT_DOCS = ["brand", "design-tokens.md", "scripts.md"];
const STACK_BRAND_PAGES = ["docs/brand/README.md", "docs/brand/voice.md"];
/** The one sentence of a kept README that sends the reader to the stack's design page. */
const DESIGN_SENTENCE = /^The visual direction \([^\n]*?\[DESIGN\.md\]\(\.\.\/\.\.\/DESIGN\.md\)\. /mu;

/**
 * The app product keeps the stack's docs, which describe its code. It loses the stack's history, brand direction, plans and
 * voice. Nothing a project runs reads them: the design tooling writes its own `PRODUCT.md` and `DESIGN.md`.
 */
const APP_STACK_NOTES = [
	"CHANGELOG.md",
	"DESIGN.md",
	"PRODUCT.md",
	"docs/brand/voice.md",
	"docs/capture-tool-plan.md",
	"docs/starter-master-list.md",
	"docs/starter-plan.md",
];
const VOICE_ROW = /^\| `voice\.md` .*\n/mu;
const DESIGN_POINTER = /; the visual direction is in the root\n\[DESIGN\.md\][\s\S]*?look for them there\./u;
const DESIGN_BULLET = /^- The visual direction is in the root \[DESIGN\.md\].*\n/mu;
const PLAN_BULLET = /^- \*\*Full design:\*\* Phase 9 of `docs\/starter-plan\.md`.*\n/mu;
const BADGE_PICTURES = /^!\[[^\]]*\]\(\.\.\/apps\/docs\/public\/badges\/.*\n\n/gmu;
/** Roadmap sections about the stack as a thing to publish. */
const STACK_ROADMAP = ["## Starter for everyone", "## Packaging", "## Capture tool"];

export const appDocsPlan = () => ({
	candidates: [],
	edits: [
		text("ui-libs/design-system/README.md", DESIGN_SENTENCE, ""),
		text("docs/brand/README.md", VOICE_ROW, ""),
		text("docs/brand/README.md", DESIGN_POINTER, "."),
		text("docs/brand.md", VOICE_ROW, ""),
		text("docs/brand.md", DESIGN_BULLET, ""),
		text("docs/backlog.md", PLAN_BULLET, ""),
		// The folder arrives with the project's first note.
		text("AGENTS.md", ", saved in `.trail/learnings/`", ""),
		// Links into the React app and the docs site, which this product does not have.
		text(
			"docs/capture.md",
			"[`apps/todo-ui/capture.yaml`](../apps/todo-ui/capture.yaml)",
			"The stack's `apps/todo-ui/capture.yaml`"
		),
		text("docs/using-the-packages.md", BADGE_PICTURES, ""),
		...STACK_ROADMAP.map((heading) => section("docs/backlog.md", heading)),
	],
	paths: APP_STACK_NOTES,
});

export const docsPlan = (root) => ({
	candidates: [],
	edits: [text("ui-libs/design-system/README.md", DESIGN_SENTENCE, "")],
	paths: [
		...ROOT_FILES,
		...STACK_BRAND_PAGES,
		...readdirSync(join(root, "docs"))
			.filter((name) => !(name.startsWith(".") || KEPT_DOCS.includes(name)))
			.map((name) => `docs/${name}`),
	],
});

/** Read before anything is written: the templates are deleted with the rest of `scripts/`. */
export const readTemplates = (root) =>
	Object.entries(TEMPLATES).map(([template, file]) => ({
		content: readFileSync(join(root, "scripts/project/templates", template), "utf8"),
		file,
	}));

/** A part of a template kept only when its name holds: `<!-- example -->` ... `<!-- /example -->`. */
const BLOCK = /^<!-- (?<name>[a-z-]+) -->\n(?<body>[\s\S]*?)^<!-- \/\k<name> -->\n/gmu;
const PLACEHOLDER = /\{\{(?<key>[a-z]+)\}\}/gu;

export const renderTemplate = (content, { dropExample, signIn = true, values }) => {
	// `api` is the one service of a project with neither sign-in nor the example.
	const blocks = { api: dropExample && !signIn, example: !dropExample, "no-sign-in": !signIn, "sign-in": signIn };
	return content
		.replace(BLOCK, (_, name, body) => {
			if (!(name in blocks)) {
				throw new Error(`A template has a block <!-- ${name} -->, which means nothing.`);
			}
			return blocks[name] ? body : "";
		})
		.replace(PLACEHOLDER, (_, key) => {
			const value = { site: SITE_URL, ...values }[key];
			if (value === undefined) {
				throw new Error(`A template names {{${key}}}, which has no value.`);
			}
			return value;
		});
};

export const writeTemplates = ({ dropExample, root, signIn, templates, values }) => {
	for (const { content, file } of templates) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		writeFileSync(join(root, file), renderTemplate(content, { dropExample, signIn, values }));
	}
};

const LINKABLE = /\.(?:md|toml|yaml|yml)$/u;
const LINK = /\]\((?<target>(?:\.\.?\/)*docs\/[\w./-]+)(?<hash>#[\w-]*)?\)/gu;
const MENTION = /(?<![\w./-])docs\/(?<name>[\w-]+\.md)(?<hash>#[\w-]*)?/gu;
const SEE = /[Ss]ee `?$/u;

/**
 * Points links and mentions of the website's pages at the website, in the documents and configuration among `files`.
 * `pages` is the site's page list. A project keeps its own learnings file, so only a "see docs/learnings.md" means the stack's.
 */
export const linkDocsToSite = ({ files, pages, root }) => {
	const pageUrl = (name, hash = "") => `${SITE_URL}/docs/${name.slice(0, -".md".length)}/${hash}`;
	for (const file of files.filter((path) => LINKABLE.test(path))) {
		const before = readFileSync(join(root, file), "utf8");
		const after = before
			.replace(LINK, (link, target, hash) => {
				const path = posix.join(posix.dirname(file), target);
				const name = posix.basename(path);
				if (path === `docs/diagrams/${name}`) {
					return `](${SITE_URL}/diagrams/${name})`;
				}
				return path === `docs/${name}` && name !== "learnings.md" && pages.includes(name) ? `](${pageUrl(name, hash)})` : link;
			})
			.replace(MENTION, (mention, name, hash, offset, whole) => {
				const own = name === "learnings.md" && !SEE.test(whole.slice(0, offset));
				return pages.includes(name) && !own ? pageUrl(name, hash) : mention;
			});
		if (after !== before) {
			writeFileSync(join(root, file), after);
		}
	}
};
