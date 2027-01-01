/**
 * A project gets the shared scripts from `@gentlemans-stack/scripts`, so its copy loses `scripts/` and everything that called a
 * file there calls `stack-scripts <command>` instead. The same list drops the pages and skills that only describe those files or
 * a stack folder that is now installed from npm.
 *
 * Used by: `scripts/project/init-project.mjs`.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The script files that are now `stack-scripts` commands, by the path the stack calls them by. */
export const SCRIPT_COMMANDS = {
	"scripts/agent-hooks/flutter-stop.mjs": "flutter-stop-hook",
	"scripts/checks/check-built-links.mjs": "check-built-links",
	"scripts/checks/check-bundle-size.mjs": "check-bundle-size",
	"scripts/checks/check-iam-boundary.mjs": "check-iam-boundary",
	"scripts/checks/check-mutations.mjs": "check-mutations",
	"scripts/checks/docs-lint.mjs": "docs-lint",
	"scripts/checks/review-focus.mjs": "review-focus",
	"scripts/checks/serve-static.mjs": "serve-static",
	"scripts/docker/build-docker-image.mjs": "docker-build",
	"scripts/docker/run-docker-image.mjs": "docker-run",
	"scripts/docker/sync-bundle-dependencies.mjs": "docker-sync-deps",
	"scripts/flutter/build-bundles.mjs": "flutter-build-bundles",
	"scripts/flutter/build-check.mjs": "flutter-build-check",
	"scripts/flutter/build-release.mjs": "flutter-build-release",
	"scripts/flutter/bundle-fonts.mjs": "flutter-bundle-fonts",
	"scripts/flutter/codegen.mjs": "flutter-codegen",
	"scripts/flutter/e2e-web.mjs": "flutter-e2e-web",
	"scripts/flutter/filter-app-spec.mjs": "flutter-filter-app-spec",
	"scripts/flutter/firebase-setup.mjs": "flutter-firebase-setup",
	"scripts/flutter/generate-assets.mjs": "flutter-generate-assets",
	"scripts/flutter/prepare-web-deploy.mjs": "flutter-prepare-web-deploy",
	"scripts/flutter/rename-app.mjs": "flutter-rename-app",
	"scripts/flutter/run-all.mjs": "flutter-run-all",
	"scripts/flutter/sync-api-schema.mjs": "flutter-sync-api-schema",
	"scripts/infra/worktree-env.mjs": "worktree-env",
	"scripts/observability/decode-stack.mjs": "decode-stack",
	"scripts/observability/keep-source-maps.mjs": "keep-source-maps",
	"scripts/release/bump-version.mjs": "bump",
	"scripts/web/prepare-static-deploy.mjs": "prepare-static-deploy",
	"ui-libs/design-tokens/scripts/generate.mjs": "design-tokens",
};

/**
 * What goes: all of `scripts/` (the shipped files, the stack's own checks, the release and project tools, the dashboard
 * screenshots and their tests), and the skills, evals and page that are about writing or listing those files.
 */
export const REMOVED_PATHS = [
	".claude/evals/behavior/bash-script-request",
	".claude/evals/triggers/script-writer",
	".claude/skills/script-writer",
	"docs/scripts.md",
	"scripts",
	"ui-libs/design-tokens/scripts",
];

const BIN = "stack-scripts";
const SHELL = "pnpm exec stack-scripts";

/** Files that call or name a script, and how a command is typed there: `bin` where pnpm or Nx puts it on the PATH. */
const CALLERS = {
	".github/workflows/_budgets.yml": SHELL,
	".github/workflows/_verify.yml": SHELL,
	"AGENTS.md": SHELL,
	"apps/todo-mobile/analysis_options.yaml": SHELL,
	"apps/todo-mobile/project.json": BIN,
	"apps/todo-mobile/README.md": SHELL,
	"apps/todo-mobile/swagger_parser.yaml": SHELL,
	"apps/todo-site/package.json": BIN,
	"apps/todo-site/README.md": SHELL,
	"apps/todo-ui/package.json": BIN,
	"apps/todo-ui/README.md": SHELL,
	"CLAUDE.md": SHELL,
	"docs/anti-patterns.md": SHELL,
	"docs/ci-cd.md": SHELL,
	"docs/correctness.md": SHELL,
	"docs/flutter-targets.md": SHELL,
	"docs/identity.md": SHELL,
	"docs/observability.md": SHELL,
	"docs/stack-tooling.md": SHELL,
	"lefthook.yml": SHELL,
	"package.json": BIN,
	"README.md": SHELL,
	"services/iam-service/package.json": BIN,
	"services/todo-service/package.json": BIN,
	"stryker.config.mjs": SHELL,
	"ui-libs/design-tokens/package.json": BIN,
};

/** Its only mention is in a section or a hook an earlier list removes, so it may be gone by the time this runs. */
const MAY_HAVE_NONE = new Set([".claude/settings.json", "apps/todo-mobile/README.md"]);

const CACHE_INPUT = '{ "externalDependencies": ["@gentlemans-stack/scripts"] }';

/** The editor schemas of the brand files now come with the installed package. */
const brandSchema = (file) => ({
	file,
	from: "../../tools/brand-assets/schemas/",
	to: "../../node_modules/@gentlemans-stack/brand-assets/schemas/",
});

/** A prose mention of the brand tool's folder, as the package it is now installed as. */
const brandPackage = (file) => ({ file, from: /tools\/brand-assets/gu, to: "@gentlemans-stack/brand-assets" });

/** Edits that are more than a changed command, applied before the commands are rewritten. */
const EDITS = [
	{
		file: ".claude/settings.json",
		// biome-ignore lint/suspicious/noTemplateCurlyInString: shell syntax, matched as text
		from: '"node \\"${CLAUDE_PROJECT_DIR:-.}/scripts/agent-hooks/flutter-stop.mjs\\""',
		// biome-ignore lint/suspicious/noTemplateCurlyInString: shell syntax, written as text
		to: '"pnpm --dir \\"${CLAUDE_PROJECT_DIR:-.}\\" exec stack-scripts flutter-stop-hook"',
	},
	{ file: ".fallowrc.json", from: /^ *"(?:scripts|tools\/brand-assets|ui-libs\/design-tokens\/scripts)\/[^"]*",\n/gmu, to: "" },
	// The deploy scripts come with `@gentlemans-stack/cloud-run`; `platforms/` is not in the project.
	{
		file: ".github/workflows/deploy-cloud-run.yml",
		from: "run: platforms/gcp/cloud-run/deploy-cloud-run.sh",
		to: "run: pnpm exec deploy-cloud-run",
	},
	{
		file: ".github/workflows/deploy-cloud-run.yml",
		from: /platforms\/gcp\/cloud-run\/README\.md/gu,
		to: "the @gentlemans-stack/cloud-run README",
	},
	{
		file: "apps/todo-ui/cloud-run.config.sh",
		from: "platforms/gcp/cloud-run/deploy-cloud-run.sh; see its README",
		to: "deploy-cloud-run; see the @gentlemans-stack/cloud-run README",
	},
	{ file: ".github/workflows/_verify.yml", from: "      - run: pnpm test:scripts\n", to: "" },
	{ file: ".github/workflows/_verify.yml", from: /\n {2}stack-sync:\n[\s\S]*?sync-from-stack\.mjs --check\n/u, to: "" },
	{ file: "AGENTS.md", from: /^pnpm docs:scripts .*\n/mu, to: "" },
	{ file: "AGENTS.md", from: /^pnpm test:scripts .*\n/mu, to: "" },
	{ file: "AGENTS.md", from: /^node scripts\/project\/init-project\.mjs .*\n/mu, to: "" },
	{ file: "AGENTS.md", from: / A new method-specific file[\s\S]*?did not choose it\./u, to: "" },
	{ file: "AGENTS.md", from: /then the script tests when `scripts\/` changed,\s+/u, to: "" },
	{
		file: "AGENTS.md",
		from: /^- \*\*Scripts that ship\*\*[^\n]*\n(?: {2}[^\n]*\n)+/mu,
		to: "- **Shared scripts** come from `@gentlemans-stack/scripts` as `stack-scripts <command>` (`pnpm exec stack-scripts --help`).\n  They take the project's names from `gentlemans-stack.config.json`.\n",
	},
	{ file: "AGENTS.md", from: /^\| `docs\/scripts\.md` .*\n/mu, to: "" },
	brandSchema("apps/todo-mobile/brand-assets.config.json"),
	brandSchema("apps/todo-mobile/brand.targets.json"),
	brandSchema("apps/todo-ui/brand.targets.json"),
	brandSchema("apps/todo-site/brand.targets.json"),
	{ file: "apps/todo-site/README.md", from: /pnpm nx run brand-assets:(?<name>[a-z]+) --/gu, to: "pnpm exec brand-assets $<name>" },
	{ file: "apps/todo-ui/README.md", from: "node tools/capture/src/cli.ts", to: "pnpm exec stack-capture" },
	{
		file: "apps/todo-ui/package.json",
		from: '"{workspaceRoot}/scripts/observability/keep-source-maps.mjs"',
		to: CACHE_INPUT,
	},
	{ file: "biome.jsonc", from: /^ *"!tools\/brand-assets\/schemas",?\n/mu, to: "" },
	{ file: "docs/brand.md", from: /^## Using it in another project\n[\s\S]*?(?=^## )/mu, to: "" },
	{ file: "docs/brand.md", from: /\]\(\.\.\/tools\/brand-assets\//gu, to: "](../node_modules/@gentlemans-stack/brand-assets/" },
	{
		file: "docs/brand.md",
		from: /Both ship with `tools\/brand-assets`,\s+so `sync-from-stack` delivers them to every project that syncs it\./u,
		to: "Both ship in `@gentlemans-stack/brand-assets`.",
	},
	{
		file: "docs/brand.md",
		from: "(`tools/brand-assets/schemas/`)",
		to: "(`node_modules/@gentlemans-stack/brand-assets/schemas/`)",
	},
	brandPackage("docs/brand.md"),
	brandSchema("docs/brand/brand.identity.json"),
	{
		file: "docs/brand/README.md",
		from: /\]\(\.\.\/\.\.\/tools\/brand-assets\//gu,
		to: "](../../node_modules/@gentlemans-stack/brand-assets/",
	},
	{
		file: "docs/ci-cd.md",
		from: /The watched paths are in\s+`scripts\/lib\/review-focus\.mjs`; add your own there\./u,
		to: "The watched paths come with `@gentlemans-stack/scripts`.",
	},
	{ file: "docs/ci-cd.md", from: /^\| `identity\.yml` .*\n/mu, to: "" },
	{ file: "docs/ci-cd.md", from: "`check:scripts-doc`, ", to: "" },
	{ file: "docs/ci-cd.md", from: "`pnpm test:scripts`, the `node:test` suites in `scripts/`, and ", to: "" },
	{ file: "docs/ci-cd.md", from: /^\| `stack-sync` .*\n/mu, to: "" },
	{ file: "docs/ci-cd.md", from: " except `stack-sync`", to: "" },
	{ file: "docs/ci-cd.md", from: /^### Using the kit in another project\n[\s\S]*?(?=^## )/mu, to: "" },
	{ file: "docs/flutter-targets.md", from: "one script in `scripts/flutter/`", to: "one `stack-scripts` command" },
	{
		file: "docs/flutter-targets.md",
		from: "see `DEFAULT_APP` in `scripts/flutter/lib/app.mjs`",
		to: "see `defaultApp` in `gentlemans-stack.config.json`",
	},
	{ file: "docs/flutter-targets.md", from: /pnpm nx run brand-assets:(?<name>[a-z]+) --/gu, to: "pnpm exec brand-assets $<name>" },
	brandPackage("docs/brand/README.md"),
	brandPackage("docs/flutter-targets.md"),
	{ file: "docs/git-hooks.md", from: /^\| `scripts-doc` .*\n/mu, to: "" },
	{ file: "docs/git-hooks.md", from: /^\| `script tests` .*\n/mu, to: "" },
	{ file: "docs/git-hooks.md", from: /^- `scripts\/checks\/`[\s\S]*?explains each one\.\n/mu, to: "" },
	{ file: "docs/README.md", from: /^\| Which script does what.*\n/mu, to: "" },
	{
		file: "docs/stack-tooling.md",
		from: /\]\(\.\.\/tools\/brand-assets\//gu,
		to: "](../node_modules/@gentlemans-stack/brand-assets/",
	},
	brandPackage("docs/stack-tooling.md"),
	{
		file: "lefthook.yml",
		from: /^ +# docs\/scripts\.md is built[^\n]*\n +- name: scripts-doc\n(?: {6}[^\n]*\n)+/mu,
		to: "",
	},
	{
		file: "lefthook.yml",
		from: /^ +# The node:test suites[^\n]*\n +- name: script tests\n(?: {6}[^\n]*\n)+/mu,
		to: "",
	},
	{
		file: "LOCAL_INFRA/README.md",
		from: / After you change a dashboard, take them again with\s+`node scripts\/observability\/shoot-dashboards\.mjs`[^\n]*/u,
		to: "",
	},
	{ file: "package.json", from: '"node tools/brand-assets/brand.ts"', to: '"brand-assets brand"' },
	{ file: "package.json", from: /^ *"check:scripts-doc":.*\n/mu, to: "" },
	{ file: "package.json", from: /^ *"docs:scripts":.*\n/mu, to: "" },
	{ file: "package.json", from: /^ *"test:scripts":.*\n/mu, to: "" },
	{ file: "package.json", from: " && pnpm check:scripts-doc", to: "" },
	{ file: "README.md", from: /^Start your own project with one command\.[\s\S]*?\nbelow\.\n\n/mu, to: "" },
	{ file: "README.md", from: /^## Starting a product\n[\s\S]*?(?=^## )/mu, to: "" },
	{ file: "README.md", from: /^pnpm docs:scripts .*\n/mu, to: "" },
	{ file: "README.md", from: /^node scripts\/project\/sync-from-stack\.mjs .*\n/mu, to: "" },
	{ file: "README.md", from: /^tools\/brand-assets .*\n/mu, to: "" },
	{ file: "README.md", from: /^tools\/stack-scripts .*\n/mu, to: "" },
	{ file: "ui-libs/design-system/brand.targets.json", from: brandSchema("").from, to: brandSchema("").to },
	{ file: "ui-libs/design-tokens/package.json", from: /"\{projectRoot\}\/scripts\/generate\.mjs"/gu, to: CACHE_INPUT },
];

/** A script as it is called (`node ../../scripts/x.mjs`) or only named (`scripts/x.mjs`). */
const MENTION = /(?<node>node )?(?:\.\.\/\.\.\/)?(?<path>(?:scripts|ui-libs\/design-tokens\/scripts)\/[\w/-]+\.mjs)/gu;

const toCommands = (text, run) =>
	text.replace(MENTION, (hit, node, path) => {
		const command = SCRIPT_COMMANDS[path];
		return command === undefined ? hit : `${node ? run : BIN} ${command}`;
	});

/**
 * Deletes and edits what the lists above name under `root`. Everything is checked before anything is written, so a stale entry
 * fails the run. `removed` is what an earlier step deleted on purpose; files under it are skipped.
 */
export const applyScripts = ({ removed = [], root, write = true }) => {
	const gone = (file) => removed.some((path) => file === path || file.startsWith(`${path}/`));
	const missing = REMOVED_PATHS.filter((path) => !existsSync(join(root, path))).map((path) => `no ${path}`);
	const contents = new Map();
	const read = (file) => {
		if (!(contents.has(file) || existsSync(join(root, file)))) {
			missing.push(`no ${file}`);
			return;
		}
		return contents.get(file) ?? readFileSync(join(root, file), "utf8");
	};
	const change = (file, edit, what) => {
		const before = gone(file) ? undefined : read(file);
		if (before === undefined) {
			return;
		}
		const after = edit(before);
		if (after === before && !(removed.length > 0 && MAY_HAVE_NONE.has(file))) {
			missing.push(`${file} has no ${what}`);
		}
		contents.set(file, after);
	};
	for (const { file, from, to } of EDITS) {
		change(file, (text) => text.replace(from, to), from);
	}
	for (const [file, run] of Object.entries(CALLERS)) {
		change(file, (text) => toCommands(text, run), "script to replace");
	}
	if (missing.length > 0) {
		throw new Error(`The script list is stale (scripts/project/lib/scripts.mjs):\n  ${missing.join("\n  ")}`);
	}
	if (write) {
		for (const [file, content] of contents) {
			writeFileSync(join(root, file), content);
		}
		for (const path of REMOVED_PATHS) {
			rmSync(join(root, path), { force: true, recursive: true });
		}
	}
	return { deleted: REMOVED_PATHS, edited: [...contents.keys()].sort() };
};
