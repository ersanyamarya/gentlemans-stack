/**
 * What the web product leaves out of the stack: the Flutter app, the website of the app product (`apps/todo-site`) and
 * everything that builds, checks or describes them. It runs
 * only with the web product's own sign-in; the Firebase path, kept for the stack's checks, has its web app in Flutter. The
 * installed generators still work, so `mobile-app` can add an app later.
 *
 * The cache globs of the token target (`apps/*\/pubspec.yaml` and the Dart outputs) stay: without them Nx would replay an old
 * run for an app added later and write no theme for it.
 *
 * A listed path or text that is missing fails the run, so the list cannot go stale.
 *
 * Used by: `init-project.mjs`, and `check-identity.mjs` through `flutterReferences`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { line, text } from "./plan.mjs";

const APP = "apps/todo-mobile";
const SITE = "apps/todo-site";

export const productPlan = {
	candidates: ["firebase"],
	edits: [
		// Configuration.
		text(".claude/settings.json", /,\n {4}"Stop": \[\n[\s\S]*?\n {4}\](?=\n {2}\})/u, ""),
		text(".fallowrc.json", /,\n\s*"apps\/todo-mobile"/u, ""),
		text(".gitleaks.toml", /# A sentence of prose in a skill reference[\s\S]*?(?=# A made-up token)/u, ""),
		text("biome.jsonc", /^ *\/\/ Flutter apps, whole\.[\s\S]*?"!apps\/todo-mobile",\n/mu, ""),
		line("gentlemans-stack.config.json", '  "defaultApp":'),
		text("lefthook.yml", "Flutter, e2e and", "e2e and"),
		text("lefthook.yml", " --exclude='tag:platform:flutter'", ""),
		text(".gitleaks.toml", /\n# The made-up API keys of the demo Firebase project[\s\S]*?AIzaSyDemoOn'''\]\n/u, ""),
		// CI.
		text(".github/actions/setup/action.yml", ", mongodb-memory-server and Flutter.", " and mongodb-memory-server."),
		text(".github/actions/setup/action.yml", /^ {2}flutter:\n[\s\S]*?default: "3[^\n]*\n/mu, ""),
		text(".github/actions/setup/action.yml", /\n {4}- if: inputs\.flutter == 'true'\n[\s\S]*?flutter-version \}\}\n/u, ""),
		text(".github/workflows/_verify.yml", "the todo-ui e2e, Flutter, trail", "the todo-ui e2e, trail"),
		text(".github/workflows/_verify.yml", /^ {6}e2e-web-project:\n[\s\S]*?(?=^ {6}e2e-services:)/mu, ""),
		text(".github/workflows/_verify.yml", /^ {6}flutter-filters:\n[\s\S]*?(?=^ {6}run-trail:)/mu, ""),
		text(
			".github/workflows/_verify.yml",
			"      - run: pnpm verify\n",
			"      - run: pnpm verify\n      # Stale or hand-edited token outputs.\n      - run: pnpm nx run-many -t generate-check\n"
		),
		text(".github/workflows/_verify.yml", " --exclude='tag:platform:flutter'", ""),
		text(".github/workflows/_verify.yml", /^ {2}# The web app of a Firebase project[\s\S]*?(?=^ {2}trail:)/mu, ""),
		// The app product's website.
		text(".github/workflows/ci.yml", /\n {2}site:\n(?: {4}.*\n)+/u, ""),
		text(".gitignore", /^apps\/todo-site\/build\/\napps\/todo-site\/test-results\/\n/mu, ""),
		text("services/iam-service/README.md", /^With Firebase sign-in, \[todo-site\].*\n.*\n\n/mu, ""),
		text("tsconfig.json", /,\s*\{\s*"path":\s*"\.\/apps\/todo-site"\s*\}/u, ""),
		// Source comments and copy.
		text("apps/todo-ui/src/routes/design.tsx", "the mobile app is generated from", "the email templates are generated from"),
		text("services/iam-service/__tests__/app.spec.ts", "A native app (todo-mobile) sends", "A native app sends"),
		// Pages that stay. The stack's own are replaced by lib/docs.mjs.
		// The generator writes this page; this is what it writes without a Flutter app.
		text("docs/design-tokens.md", " each Flutter app consumes `lib/core/theme/app_tokens.g.dart`;", ""),
		text("docs/design-tokens.md", " and the Design tokens screen in the mobile app", ""),
		text("ui-libs/design-tokens/README.md", /^!\[tokens\.json generates.*\n\n/mu, ""),
		line("ui-libs/design-tokens/README.md", "| `apps/*/lib/core/theme/app_tokens.g.dart` |"),
		line("ui-libs/design-tokens/README.md", "| `apps/*/assets/fonts/` |"),
		text("ui-libs/design-tokens/README.md", " and the Design tokens screen in each mobile app", ""),
	],
	paths: [
		APP,
		SITE,
		".claude/evals/triggers/add-flutter-page",
		".claude/evals/triggers/add-synced-record",
		".claude/skills/add-flutter-page",
		".claude/skills/add-synced-record",
	],
};

const FLUTTER = /flutter|todo-mobile|acme-app-mobile|\bdart\b|pubspec|mobile[- ]app/iu;
/**
 * What may still say Flutter in a web project: trail's files, and the token source and cache globs that keep `mobile-app`
 * working for an app added later.
 */
const MAY_NAME_FLUTTER = [
	/^\.trail\//u,
	// The shared editor settings are the same in every project.
	/^\.editorconfig$/u,
	/^ui-libs\/design-tokens\/(?:package\.json|src\/tokens\.json|fonts\/)/u,
];

/** `file:line` of each Flutter reference among `files` (paths under `root`) that a web project should not have. */
export const flutterReferences = ({ files, root }) =>
	files
		.filter((file) => !MAY_NAME_FLUTTER.some((pattern) => pattern.test(file)))
		.flatMap((file) => {
			const content = readFileSync(join(root, file), "utf8");
			if (content.includes("\0")) {
				return [];
			}
			const at = content.split("\n").findIndex((row) => FLUTTER.test(row));
			return at === -1 ? [] : [`${file}:${at + 1}`];
		});
