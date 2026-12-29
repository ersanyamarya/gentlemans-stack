/**
 * What the web product leaves out of the stack: the Flutter app and everything that builds, checks or describes it. It runs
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
import { bullet, line, lines, section, text } from "./plan.mjs";

const APP = "apps/todo-mobile";

export const productPlan = {
	candidates: [],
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
		// Source comments and copy.
		text("apps/todo-ui/src/routes/design.tsx", "the mobile app is generated from", "the email templates are generated from"),
		text("services/iam-service/__tests__/app.spec.ts", "A native app (todo-mobile) sends", "A native app sends"),
		// Root pages.
		text("AGENTS.md", "repository tests,\nFlutter page).", "repository tests)."),
		text("AGENTS.md", /New Flutter app: see\n\[docs\/adding-a-mobile-app\.md\]\(docs\/adding-a-mobile-app\.md\)\. /u, ""),
		text(
			"AGENTS.md",
			"Storybook and API-reference icons and the Flutter icons from them",
			"Storybook and API-reference icons from them"
		),
		text("AGENTS.md", "(WOFF2 for web, TTF copied into each Flutter app)", "(WOFF2 for web)"),
		text("AGENTS.md", "a new web app or Flutter app gets", "a new web app gets"),
		text(
			"AGENTS.md",
			"(`@gentlemans-stack/biome-config`), `.editorconfig` and every Flutter app's `analysis_options.yaml`\n  (`lint/strict`) are",
			"(`@gentlemans-stack/biome-config`) and `.editorconfig` are"
		),
		line("AGENTS.md", "| `docs/adding-a-mobile-app.md` |"),
		text("CLAUDE.md", "(`general`, `flutter`, `mongodb`, `web`)", "(`general`, `mongodb`, `web`)"),
		text("CLAUDE.md", /, and a Stop hook,\n`scripts\/agent-hooks\/flutter-stop\.mjs`[\s\S]*?no Dart file changed\./u, "."),
		bullet("CLAUDE.md", "- **flutter-quality-gate**"),
		bullet("CLAUDE.md", "- **flutter-logging-strategy**"),
		text("DESIGN.md", "into web (`@font-face`) and every Flutter app.", "into web (`@font-face`)."),
		text("PRODUCT.md", "React web app, Flutter mobile app, email templates", "React web app, email templates"),
		text("PRODUCT.md", "web, Flutter and email all look", "web and email all look"),
		text(
			"PRODUCT.md",
			"drives three platforms. The web theme, every Flutter app's theme and",
			"drives every surface. The web theme and"
		),
		text("PRODUCT.md", "the three stay in sync", "they stay in sync"),
		line("PRODUCT.md", "- Mobile: `apps/todo-mobile`"),
		text("PRODUCT.md", "for web, Flutter and email, and keep", "for web and email, and keep"),
		text("PRODUCT.md", "- Web, Flutter and email stay", "- Web and email stay"),
		line("README.md", "| Mobile |"),
		text("README.md", "web apps and mobile apps, so new code", "and web apps, so new code"),
		line("README.md", "- Flutter SDK"),
		text("README.md", "repository tests, Flutter page and more", "repository tests and more"),
		text("README.md", "`--bundle flutter`, `--bundle mongodb`", "`--bundle mongodb`"),
		line("README.md", "pnpm nx g @gentlemans-stack/nx-plugin:mobile-app "),
		line("README.md", "pnpm nx g @gentlemans-stack/nx-plugin:mobile-app-rename "),
		text("README.md", "regenerate web CSS + Flutter theme from", "regenerate web CSS from"),
		line("README.md", "pnpm nx run <mobile-app>:"),
		text("README.md", "single source for the web theme and every Flutter app's theme", "single source for the web theme"),
		line("README.md", "apps/todo-mobile "),
		text("README.md", /(?<kept>^tools\/nx-plugin .*mcp-server), mobile-app,/mu, "$<kept>,"),
		text("README.md", "design tokens and Flutter targets (map:", "design tokens (map:"),
		text("README.md", /flutter\/ \(device and\n\s+release builds\), /u, ""),
		// Docs.
		line("docs/README.md", "| How do I add a Flutter app?"),
		text("docs/anti-patterns.md", "`mcp-server`, `mobile-app`, `mobile-app-rename` and", "`mcp-server` and"),
		text("docs/architecture.md", "for the web, Flutter and email", "for the web and email"),
		text("docs/backlog.md", "server-render errors and the Flutter app.", "server-render errors."),
		text("docs/backlog.md", "### Design tokens for web and Flutter (built)", "### Design tokens (built)"),
		text("docs/backlog.md", "the email colors and every Flutter app's theme:", "and the email colors:"),
		text("docs/backlog.md", "services, web apps and mobile apps:", "services and web apps:"),
		section("docs/backlog.md", "### Login in todo-mobile"),
		text("docs/backlog.md", "the todo-ui e2e, Flutter checks and", "the todo-ui e2e and"),
		section("docs/backlog.md", "## Starter for everyone"),
		section("docs/backlog.md", "## Capture tool (planned)"),
		section("docs/backlog.md", "### Identity choice follow-ups"),
		section("docs/backlog.md", "## todo-mobile follow-ups"),
		text("docs/ci-cd.md", / A Flutter job runs\nonly when mobile files change, and/u, " Also"),
		text("docs/ci-cd.md", " --exclude=tag:platform:flutter", ""),
		line("docs/ci-cd.md", "| `e2e-web` |"),
		line("docs/ci-cd.md", "| `changes` and `flutter` |"),
		text("docs/ci-cd.md", /a skipped job, such as `flutter` when no mobile file changed, as passed\./u, "a skipped job as passed."),
		line("docs/ci-cd.md", "| Flutter SDK and pub cache |"),
		line("docs/ci-cd.md", "| flutter (when it runs) |"),
		text("docs/ci-cd.md", "Playwright and Flutter restore", "and Playwright restore"),
		text("docs/ci-cd.md", /, and the Flutter version\n {2}there must equal the one in `apps\/todo-mobile\/README\.md`\./u, "."),
		text("docs/forms.md", "portable to the server and Flutter.", "portable to the server."),
		text("docs/generators.md", /^!\[The generators in dependency order.*\n\n/mu, ""),
		line("docs/generators.md", "| `mobile-app` |"),
		line("docs/generators.md", "| `mobile-app-rename` |"),
		text("docs/generators.md", " each Flutter app's `analysis_options.yaml`", " the apps' lint settings"),
		bullet("docs/generators.md", "- `mobile-app` takes"),
		text(
			"docs/generators.md",
			"`mobile-app` and `deployable-web-app --createDesignSystem` use",
			"`deployable-web-app --createDesignSystem` uses"
		),
		text("docs/generators.md", /\s+\(it needs `dart` when there is a Flutter app\)/u, ""),
		bullet("docs/generators.md", "- `mobile-app` writes"),
		text("docs/generators.md", " runs `flutter analyze` on the mobile app when Flutter is installed,", ""),
		text("docs/git-hooks.md", " Leaves Flutter to CI", ""),
		text("docs/git-hooks.md", "the Flutter checks, ", ""),
		bullet("docs/identity.md", "- The mobile app. `apps/todo-mobile`"),
		bullet("docs/identity.md", "- The mobile app signs in"),
		text("docs/layers.md", "on a server or as a source for Flutter", "or on a server"),
		text("docs/layers.md", "feeds the web, every Flutter app", "feeds the web"),
		line("docs/meta.json", '    "adding-a-mobile-app",'),
		line("docs/meta.json", '    "flutter-targets",'),
		text("docs/observability.md", "during the server render and in the Flutter app are", "during the server render are"),
		text("docs/overview.md", "a web app, a mobile app, APIs", "a web app, APIs"),
		text("docs/overview.md", /^!\[todo-ui .*\(diagrams\/system-map\.svg\)\n\n/mu, ""),
		text("docs/overview.md", /^- Two apps\..*\n(?: {2}.*\n)*/mu, "- One web app. `apps/todo-ui` is the TanStack Start web app.\n"),
		text("docs/overview.md", ", [Adding a mobile app](adding-a-mobile-app.md)", ""),
		text("docs/stack.md", "[Web, mobile and email](stack-frontend.md)", "[Web and email](stack-frontend.md)"),
		text("docs/stack.md", "Tailwind, Flutter and React Email.", "Tailwind, and React Email."),
		lines("docs/stack.md", /^\| Mobile \|.*\n/gmu),
		line("docs/stack.md", "- [Flutter]("),
		line("docs/stack.md", "- [Generated Dio clients"),
		text("docs/stack-backend.md", "portable to the server and Flutter.", "portable to the server."),
		text("docs/stack-backend.md", "The JWT step and `todo-mobile` login are built.", "The JWT step is built."),
		text("docs/stack-frontend.md", '"Stack: web, mobile and email"', '"Stack: web and email"'),
		text("docs/stack-frontend.md", "on the web, Flutter on mobile and React Email", "on the web and React Email"),
		text("docs/stack-frontend.md", "the web app, the mobile app and email templates", "the web app and email templates"),
		text("docs/stack-frontend.md", "the same file that themes the Flutter apps.", "the same file that colors the emails."),
		section("docs/stack-frontend.md", "### Flutter"),
		section("docs/stack-frontend.md", "### Generated Dio clients"),
		text(
			"docs/stack-tooling.md",
			", `.editorconfig` and every Flutter app's\n  `analysis_options.yaml` are",
			" and `.editorconfig` are"
		),
		text("docs/stack-tooling.md", "`mcp-server`, `mobile-app`, `mobile-app-rename` and", "`mcp-server` and"),
		text("docs/stack-tooling.md", / `mobile-app` always generates[\s\S]*?`store-assets`\)\./u, ""),
		text("docs/stack-tooling.md", / Capture is a Flutter integration test[\s\S]*?never in the tool\./u, ""),
		text(
			"docs/stack-tooling.md",
			"Storybook and API-reference icons and the Flutter icons and splash.",
			"Storybook and API-reference icons."
		),
		text("docs/tokens.md", "of the web apps, every Flutter app and the email templates", "of the web apps and the email templates"),
		text(
			"docs/tokens.md",
			"CSS, Dart and TypeScript each platform reads, so the web, mobile and email",
			"CSS and TypeScript each reader needs, so web and email"
		),
		text("docs/tokens.md", /^!\[tokens\.json generates.*\n\n/mu, ""),
		line("docs/tokens.md", "- Flutter: "),
		text("docs/tokens.md", ", and to Material's `error*` roles plus `context.status` in Flutter", ""),
		text("docs/tokens.md", / The emoji font \(`font\.emoji`[\s\S]*?use their own\./u, ""),
		text("docs/tokens.md", / It formats the Flutter themes with `dart format`, so it needs the Dart SDK\./u, ""),
		text("docs/tokens.md", " and the Design tokens screen in `apps/todo-mobile`", ""),
		text("docs/tokens.md", "`tokens.css`, `app_tokens.g.dart`, `email-tokens.g.ts`", "`tokens.css`, `email-tokens.g.ts`"),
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
		".claude/evals/triggers/add-flutter-page",
		".claude/skills/add-flutter-page",
		"docs/adding-a-mobile-app.md",
		// The stack's own plans, most of them about the app product.
		"docs/capture-tool-plan.md",
		"docs/starter-master-list.md",
		"docs/starter-plan.md",
		"docs/diagrams/design-tokens-pipeline.svg",
		"docs/diagrams/generators-chain.svg",
		"docs/diagrams/system-map.svg",
		"docs/flutter-targets.md",
	],
};

const FLUTTER = /flutter|todo-mobile|acme-app-mobile|\bdart\b|pubspec|mobile[- ]app/iu;
/**
 * What may still say Flutter in a web project: history, the pages about what the installed brand and capture packages can
 * do, and the token source and cache globs that keep `mobile-app` working for an app added later.
 */
const MAY_NAME_FLUTTER = [
	/^\.trail\//u,
	/^CHANGELOG\.md$/u,
	// The shared editor settings are the same in every project.
	/^\.editorconfig$/u,
	/^docs\/(?:brand|capture|learnings)\.md$/u,
	/^docs\/brand\/README\.md$/u,
	/^docs\/diagrams\/brand-pipeline\.svg$/u,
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
