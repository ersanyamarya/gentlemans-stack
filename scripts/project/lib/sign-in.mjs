/**
 * What `--no-sign-in` takes out of a web project: sign-in and workspaces, so `iam-service`, the workspace and audit packages,
 * their pages, and everything that configures or describes them. What is left is the web app (a landing page and a dashboard
 * anyone can open) and one service of its own: `todo-service` with the example, or a new `api-service` without it.
 *
 * Code that only makes sense without sign-in is in `scripts/project/templates/no-sign-in/` (`web` always, then `example` or
 * `bare`), by the path it is written to. A template replaces a file that must exist, unless `NEW_FILES` names it. A listed path
 * or text that is missing fails the run, so the lists cannot go stale.
 *
 * Used by: `init-project.mjs`, and `check-identity.mjs` through `signInReferences`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { HOME_ROUTE } from "./example.mjs";
import { bullet, escapeRegex, line, lines, section, text } from "./plan.mjs";

const UI = "apps/todo-ui";
const SERVICE = "services/todo-service";
const API = "services/api-service";
const TEMPLATES = "scripts/project/templates/no-sign-in";
const TEMPLATE = /\.tmpl$/u;
/** Templates that write a file the stack does not have. */
const NEW_FILES = new Set([`${API}/__tests__/app.spec.ts`]);
const TODOS = /\/dashboard\/todos/gu;

const ui = (file) => `${UI}/${file}`;

/** `{ [path]: content }` of one folder of templates. */
const readFolder = (root, folder, inside = "") => {
	const dir = join(root, TEMPLATES, folder, inside);
	return Object.assign(
		{},
		...readdirSync(dir, { withFileTypes: true }).map((entry) => {
			const path = inside ? `${inside}/${entry.name}` : entry.name;
			return entry.isDirectory()
				? readFolder(root, folder, path)
				: { [path.replace(TEMPLATE, "")]: readFileSync(join(dir, entry.name), "utf8") };
		})
	);
};

/** Removes the tsconfig project references to the folder or package `name`. */
const reference = (file, name) => {
	const named = new RegExp(`/${escapeRegex(name)}(?:/tsconfig\\.lib\\.json)?$`, "u");
	return text(file, `/${name}`, (content) => {
		const config = JSON.parse(content);
		return `${JSON.stringify({ ...config, references: config.references.filter(({ path }) => !named.test(path)) }, null, 2)}\n`;
	});
};
const dependency = (file, name) => text(file, new RegExp(`\\n\\s*"${escapeRegex(name)}": "[^"]+",?`, "u"), "");

/** The message files keep only these; a key that is gone from the stack fails the run. */
const KEPT_MESSAGES = [
	"app_name",
	"dashboard_title",
	"error_screen_description",
	"error_screen_home",
	"error_screen_retry",
	"error_screen_title",
	"landing_about_body",
	"landing_about_title",
	"landing_contact_body",
	"landing_contact_title",
	"landing_dashboard",
	"landing_feature_one_body",
	"landing_feature_one_title",
	"landing_feature_three_body",
	"landing_feature_three_title",
	"landing_feature_two_body",
	"landing_feature_two_title",
	"landing_features_title",
	"landing_intro",
	"landing_nav_app",
	"locale_navigation",
	"not_found_description",
	"not_found_title",
];
const TODO_MESSAGES = [
	"nav_todos",
	"todo_add",
	"todo_complete",
	"todo_delete",
	"todo_done",
	"todo_empty",
	"todo_intro",
	"todo_loading",
	"todo_more",
	"todo_open",
	"todo_placeholder",
	"todo_service_error",
	"todo_title",
];
const HOME_MESSAGES = {
	de: { home_intro: "Hier beginnt dein Produkt. Neue Seiten liegen unter src/routes/dashboard.", home_title: "Start" },
	en: { home_intro: "Your product starts here. New pages go under src/routes/dashboard.", home_title: "Home" },
};

const messages = (locale, dropExample) => {
	const file = ui(`messages/${locale}.json`);
	const added = dropExample ? { ...HOME_MESSAGES[locale], nav_home: HOME_MESSAGES[locale].home_title } : {};
	const keep = (content) => {
		const all = JSON.parse(content);
		const keys = [...KEPT_MESSAGES, ...(dropExample ? [] : TODO_MESSAGES)];
		// The form builder's own words stay, for the forms the project will add.
		keys.push(...Object.keys(all).filter((key) => key.startsWith("form_")));
		const gone = keys.filter((key) => !(key in all));
		if (gone.length > 0) {
			throw new Error(`scripts/project/lib/sign-in.mjs keeps messages that ${file} does not have: ${gone.join(", ")}`);
		}
		const kept = Object.fromEntries(
			[...keys.map((key) => [key, all[key]]), ...Object.entries(added)].sort(([a], [b]) => a.localeCompare(b))
		);
		return `${JSON.stringify(kept, null, 2)}\n`;
	};
	return text(file, '"app_name"', keep);
};

const SIGN_IN_PACKAGES = [
	"contracts/workspace-contracts",
	"domains/audit-domain",
	"domains/workspace-domain",
	"models/audit-model",
	"models/workspace-model",
	"services/iam-service",
];

/** Paths that go in both cases. */
const REMOVED = [
	// The database users that keep other services out of the sign-in data.
	"docs/database-users.md",
	"scripts/infra/mongo-users.mjs",
	"scripts/infra/mongo-users.test.mjs",
	// The sign-in service and what only it and the pages behind it use.
	// The sign-in service and the packages only it uses (`libs/auth-iam` is published, so it goes with those).
	...SIGN_IN_PACKAGES,
	"LOCAL_INFRA/redis/acl.d/20-iam-service.acl",
	// The Auth emulator's configuration.
	"LOCAL_INFRA/firebase.json",
	// Its task is a limit per signed-in user.
	".claude/evals/behavior/rate-limited-endpoint",
	// Mail jobs, which only the sign-in service runs.
	"LOCAL_INFRA/grafana/dashboards/jobs-and-data.json",
	"apps/email-templates/src/emails/invitation.tsx",
	"apps/email-templates/src/emails/reset-password.tsx",
	"apps/email-templates/src/emails/verify-email.tsx",
	// The web app: its pages behind sign-in, their helpers, and the screenshots and browser tests that sign in.
	ui("capture"),
	ui("capture.yaml"),
	ui("e2e/account-password.spec.ts"),
	ui("e2e/activity.spec.ts"),
	ui("e2e/bulk-invite.spec.ts"),
	ui("e2e/cleanup.ts"),
	ui("e2e/create-workspace.spec.ts"),
	ui("e2e/error-reporting.spec.ts"),
	ui("e2e/fixtures.ts"),
	ui("e2e/global-setup.ts"),
	ui("e2e/global-teardown.ts"),
	ui("e2e/invitation.spec.ts"),
	ui("e2e/login.spec.ts"),
	ui("e2e/mail.ts"),
	ui("e2e/recovery.spec.ts"),
	ui("e2e/todos.spec.ts"),
	ui("e2e/tracing.spec.ts"),
	ui("src/features/account"),
	ui("src/features/admin"),
	ui("src/features/dashboard/impersonation-banner.tsx"),
	ui("src/features/dashboard/nav-user.tsx"),
	ui("src/features/recovery"),
	ui("src/features/sessions"),
	ui("src/features/workspace-settings"),
	ui("src/features/workspaces"),
	ui("src/lib/auth-client.ts"),
	ui("src/lib/auth-result.ts"),
	ui("src/lib/device.ts"),
	ui("src/lib/form-schemas.spec.ts"),
	ui("src/lib/form-schemas.ts"),
	ui("src/lib/iam-orpc.ts"),
	ui("src/lib/new-password-fields.tsx"),
	ui("src/lib/safe-redirect.spec.ts"),
	ui("src/lib/safe-redirect.ts"),
	ui("src/lib/session.spec.ts"),
	ui("src/lib/session.ts"),
	ui("src/lib/use-debounced-value.ts"),
	ui("src/lib/use-form-dialog.spec.ts"),
	ui("src/lib/use-form-dialog.ts"),
	ui("src/lib/use-hash-token.spec.tsx"),
	ui("src/lib/use-hash-token.ts"),
	ui("src/routes/dashboard-menu.spec.tsx"),
	ui("src/routes/dashboard/account.tsx"),
	ui("src/routes/dashboard/admin.tsx"),
	ui("src/routes/dashboard/invite.tsx"),
	ui("src/routes/dashboard/settings.account.tsx"),
	ui("src/routes/dashboard/settings.index.tsx"),
	ui("src/routes/dashboard/settings.tsx"),
	ui("src/routes/dashboard/settings.workspace.tsx"),
	ui("src/routes/dashboard/workspace.tsx"),
	ui("src/routes/forgot-password.tsx"),
	ui("src/routes/login.tsx"),
	// The template speaks of accounts, and only the sign-in page links to it.
	ui("src/routes/privacy.tsx"),
	ui("src/routes/reset-password.tsx"),
	ui("src/routes/verify-email.tsx"),
];

const EXAMPLE_REMOVED = ["contracts/todo-contracts", "domains/todo-domain", "models/todo-model"];
const EXAMPLE_REFERENCES = EXAMPLE_REMOVED.map((path) => reference("tsconfig.json", path.split("/")[1]));
/** What the new `api-service` does not take from `todo-service`. */
const NOT_IN_API = [
	`${SERVICE}/__tests__/app.spec.ts`,
	`${SERVICE}/src/lib/openapi-schemas.ts`,
	`${SERVICE}/src/lib/create-app.ts`,
	`${SERVICE}/src/lib/config/index.ts`,
	`${SERVICE}/src/main.ts`,
	`${SERVICE}/src/migrate.ts`,
	`${SERVICE}/README.md`,
	"LOCAL_INFRA/redis/acl.d/10-todo-service.acl",
];

const API_DEPENDENCIES = [
	"@gentlemans-stack/cache",
	"@gentlemans-stack/configuration",
	"@gentlemans-stack/contract-kit",
	"@gentlemans-stack/observability",
	"@gentlemans-stack/rate-limit",
	"@gentlemans-stack/server-setup",
	"@hono/node-server",
	"@opentelemetry/api",
	"@opentelemetry/instrumentation-http",
	"@opentelemetry/instrumentation-undici",
	"@opentelemetry/sdk-node",
	"@orpc/contract",
	"@orpc/openapi",
	"@orpc/otel",
	"@orpc/server",
	"@orpc/zod",
	"evlog",
	"hono",
	"http-status-codes",
	"zod",
];

/** The workflows: no password, no mail server, and no address of a sign-in service. */
const workflowEdits = [
	text(".github/workflows/ci.yml", /\n {4}# Only the secret the gate reads.*\n {4}secrets:\n {6}E2E_PASSWORD: .*/u, ""),
	text(".github/workflows/_verify.yml", /\n {4}secrets:\n {6}E2E_PASSWORD:\n(?: {8}.*\n)+/u, ""),
	text(".github/workflows/_verify.yml", "default: mongodb redis mailpit", "default: mongodb redis"),
	text(".github/workflows/_verify.yml", "the todo-ui e2e", "the web app's e2e"),
	text(
		".github/workflows/_verify.yml",
		/ {6}- name: Write the test environment\n {8}env:\n {10}E2E_PASSWORD_SECRET[\s\S]*?(?= {6}# The dev server does not generate)/u,
		`      - name: Write the test environment
        run: |
          cp .env.example .env
          # No Collector runs in CI: turn telemetry off so the service does not log failed exports.
          echo "OTEL_SDK_DISABLED=true" >> .env
`
	),
	lines(".github/workflows/_verify.yml", /^ {6}# Mailpit catches the mails.*\n/gmu),
	lines(".github/workflows/deploy-cloud-run.yml", /^ +(?:TODO_SERVICE_IAM_URL|(?:VITE_)?IAM_SERVICE_[A-Z_]+): .*\n/gmu),
];

/** Configuration at the root and in LOCAL_INFRA. */
const configEdits = [
	text("package.json", /\n\s*"check:iam-boundary": "[^"]*",/u, ""),
	text("package.json", " && pnpm check:iam-boundary", ""),
	...SIGN_IN_PACKAGES.map((path) => reference("tsconfig.json", path.split("/")[1])),
	text("lefthook.yml", "IAM boundary, ", ""),
	text(".github/CODEOWNERS", "services/iam-service/ @org/security", "services/ @org/backend"),
	text("LOCAL_INFRA/.env.example", /^MAILPIT_SMTP_PORT=.*\nMAILPIT_UI_PORT=.*\n\n?/mu, ""),
	text("LOCAL_INFRA/README.md", /\s*\(Better Auth's adapter\s+uses them\)/u, ""),
	line("LOCAL_INFRA/mongo/init/10-gentlemans-stack.js", "// Each domain owns its own collections"),
	line("LOCAL_INFRA/README.md", "| Mail queue and data |"),
	text("LOCAL_INFRA/grafana/dashboards/overview.json", '"Mails sent"', (content) => {
		const dashboard = JSON.parse(content);
		const panels = dashboard.panels.filter((panel) => !panel.title?.startsWith("Mail"));
		return `${JSON.stringify({ ...dashboard, panels }, null, 2)}\n`;
	}),
	text(
		".claude/evals/triggers/domain-repository-tests/prompt.md",
		"listing audit events in domains/audit-domain returns the newest first",
		"a domain repository lists its newest records first"
	),
	text(".env.example", /^# IAM service\n[\s\S]*?(?=^# OpenTelemetry)/mu, ""),
	text(".env.example", /^VITE_IAM_SERVICE_URL=.*\n/mu, ""),
	text(".env.example", /^# todo-ui e2e.*\nE2E_PASSWORD=\n/mu, ""),
	text(
		".gitignore",
		/^# Playwright e2e: \.auth.*\n.*e2e\/\.auth\/\n/mu,
		"# Playwright: reports and traces can hold typed form values\n"
	),
	text("LOCAL_INFRA/docker-compose.yml", /^ {2}# Mailpit catches.*\n(?: {2}#.*\n)* {2}mailpit:\n(?: {4}.*\n)+\n?/mu, ""),
	line("LOCAL_INFRA/README.md", "- Mailpit:"),
	text("LOCAL_INFRA/README.md", /\nA service that runs a job queue also needs `\+info`[\s\S]*?20-iam-service\.acl\)\.\n/u, ""),
];

/** The skills and their evals that describe the sign-in service. */
const SKILLS = ".claude/skills";
const skillEdits = [
	text(
		`${SKILLS}/api-endpoints/SKILL.md`,
		/reference is workspaces:[\s\S]*?existing resource in the same layer\./u,
		"reference is the closest existing resource in the same layer."
	),
	text(`${SKILLS}/api-endpoints/SKILL.md`, 'to workspaces"', 'to todos"'),
	text(`${SKILLS}/api-endpoints/SKILL.md`, "as `workspace.contract.ts` does: ", ""),
	section("docs/backups.md", "## The sign-in data"),
	line("docs/README.md", "| How do I keep other services out of the sign-in database? |"),
	section(`${SKILLS}/api-endpoints/SKILL.md`, "## Auth"),
	text(`${SKILLS}/api-endpoints/SKILL.md`, /\s+\(`create` in `workspace\.contract\.ts`\)/u, ""),
	text(`${SKILLS}/api-endpoints/SKILL.md`, /runs before authentication and\n {2}knows only/u, "knows only"),
	bullet(`${SKILLS}/api-endpoints/SKILL.md`, "- For a per-user limit"),
	bullet(`${SKILLS}/app-errors/SKILL.md`, "- A misconfiguration found at request time"),
	text(`${SKILLS}/app-errors/SKILL.md`, "a missing workspace is", "a missing todo is"),
	text(
		`${SKILLS}/app-errors/SKILL.md`,
		'`{ resource: "workspace" }`, not `WORKSPACE_NOT_FOUND`',
		'`{ resource: "todo" }`, not `TODO_NOT_FOUND`'
	),
	bullet(`${SKILLS}/app-errors/SKILL.md`, "- `libs/auth` throws"),
	bullet(`${SKILLS}/domain-repository-tests/SKILL.md`, "- No auth, role or contract validation"),
	text(`${SKILLS}/library-adapter-tests/SKILL.md`, "Service handlers, auth middleware wiring and", "Service handlers and"),
	text(`${SKILLS}/domain-repository-tests/SKILL.md`, "Copy `domains/workspace-domain/src/workspace.repository.spec.ts`. ", ""),
	text(`${SKILLS}/domain-repository-tests/SKILL.md`, "## What the reference does, and why", "## What a suite does, and why"),
	text(
		`${SKILLS}/domain-repository-tests/SKILL.md`,
		/; the workspace audit hook runs in a transaction, which a\n {2}standalone server refuses\./u,
		"."
	),
	text(`${SKILLS}/email-templates/SKILL.md`, /; iam-service wires the auth mails in `[^`]*`\./u, "."),
	text(`${SKILLS}/email-templates/SKILL.md`, ", `invitation`, `reset-password`, `verify-email`", ""),
	text(".claude/evals/triggers/email-templates/prompt.md", "their password was changed", "their order has shipped"),
	text(`${SKILLS}/library-adapter-tests/SKILL.md`, /, or libs\/auth's providers \(JWT, dev, access token, provider chain\)/u, ""),
	text(`${SKILLS}/library-adapter-tests/SKILL.md`, /^## Auth providers[\s\S]*?(?=^Finish with)/mu, ""),
	text(
		`${SKILLS}/service-handler-tests/SKILL.md`,
		"service handlers, auth middleware, oRPC routers",
		"service handlers, oRPC routers"
	),
	text(`${SKILLS}/service-handler-tests/SKILL.md`, "contracts, RBAC, logging", "contracts, logging"),
	text(
		`${SKILLS}/service-handler-tests/SKILL.md`,
		/Read the service's `src\/lib\/create-app\.ts`, the contract[\s\S]*?(?=## Workflow)/u,
		"Read the service's `src/lib/create-app.ts` and its contract.\n\n"
	),
	text(`${SKILLS}/service-handler-tests/SKILL.md`, "arguments, 401, 403, contract validation", "arguments, contract validation"),
	text(
		`${SKILLS}/service-handler-tests/SKILL.md`,
		/The \[spec pattern\]\(\.\/references\/spec-patterns\.md\)[\s\S]*?(?=## Rules)/u,
		""
	),
];

/** The purge of deleted workspaces' todos: without workspaces there are none. */
const PURGE_FILES = ["__tests__/purge-orphaned-todos.spec.ts", "src/lib/purge-orphaned-todos.ts", "src/purge-todos.ts"].map(
	(file) => `${SERVICE}/${file}`
);

const withoutPurge = (content) => {
	const manifest = JSON.parse(content);
	const { "mongodb-memory-server": _mongo, ...devDependencies } = manifest.devDependencies;
	const { "purge-todos": _purge, ...targets } = manifest.nx.targets;
	manifest.devDependencies = devDependencies;
	manifest.nx.targets = targets;
	const { options } = manifest.nx.targets.build;
	options.additionalEntryPoints = options.additionalEntryPoints.filter((entry) => !entry.endsWith("/purge-todos.ts"));
	return `${JSON.stringify(manifest, null, 2)}\n`;
};

/** `todo-service` without callers to identify. */
const serviceEdits = [
	...[
		"@gentlemans-stack/audit-domain",
		"@gentlemans-stack/audit-model",
		"@gentlemans-stack/auth",
		"@gentlemans-stack/auth-iam",
		"@gentlemans-stack/workspace-domain",
		"@gentlemans-stack/workspace-model",
		"jose",
	].map((name) => dependency(`${SERVICE}/package.json`, name)),
	...["audit-domain", "audit-model", "auth", "auth-iam", "workspace-domain", "workspace-model"].map((name) =>
		reference(`${SERVICE}/tsconfig.app.json`, name)
	),
	text(`${SERVICE}/Dockerfile`, "evlog and better-auth list web frameworks", "evlog lists web frameworks"),
	lines(`${SERVICE}/cloud-run.config.sh`, /^\t"TODO_SERVICE_IAM_URL=.*\n/gmu),
];

const exampleEdits = [
	...serviceEdits,
	text(`${SERVICE}/package.json`, '"purge-todos"', withoutPurge),
	line(`${SERVICE}/Dockerfile`, "COPY --from=dependencies --chown=node:node /app/purge-todos.js"),
	line(`${SERVICE}/vitest.config.mts`, '\t\t\t\t"src/purge-todos.ts",'),
	text(`${SERVICE}/README.md`, /## Purging the todos of deleted workspaces\n[\s\S]*?(?=\n## )\n/u, ""),
	line(`${SERVICE}/README.md`, "pnpm nx run todo-service:purge-todos "),
	line(".env.example", "TODO_SERVICE_IAM_URL="),
	dependency("models/todo-model/package.json", "@gentlemans-stack/workspace-model"),
	reference("models/todo-model/tsconfig.lib.json", "workspace-model"),
	dependency("contracts/todo-contracts/package.json", "@gentlemans-stack/audit-model"),
	dependency("contracts/todo-contracts/package.json", "@gentlemans-stack/workspace-model"),
	reference("contracts/todo-contracts/tsconfig.lib.json", "audit-model"),
	reference("contracts/todo-contracts/tsconfig.lib.json", "workspace-model"),
];

/** Without the example the dashboard has an empty first page, as after `--drop-example` with sign-in. */
/** `package.json` of the service without the example: what an empty service needs, and no test helpers. */
const apiManifest = (content) => {
	const manifest = JSON.parse(withoutPurge(content));
	const { "@gentlemans-stack/test-support": _helpers, ...devDependencies } = manifest.devDependencies;
	manifest.devDependencies = devDependencies;
	manifest.dependencies = Object.fromEntries(
		Object.entries(manifest.dependencies).filter(([name]) => API_DEPENDENCIES.includes(name))
	);
	// It has no database, so nothing to migrate either.
	const { build, migrate: _migrate, ...targets } = manifest.nx.targets;
	const entries = build.options.additionalEntryPoints.filter((entry) => !entry.endsWith("/migrate.ts"));
	manifest.nx.targets = { build: { ...build, options: { ...build.options, additionalEntryPoints: entries } }, ...targets };
	return `${JSON.stringify(manifest, null, 2)}\n`;
};

const bareEdits = [
	text(`${SERVICE}/package.json`, '"@gentlemans-stack/todo-domain"', apiManifest),
	text(`${SERVICE}/Dockerfile`, "evlog and better-auth list web frameworks", "evlog lists web frameworks"),
	line(`${SERVICE}/Dockerfile`, "COPY --from=dependencies --chown=node:node /app/migrate.js"),
	line(`${SERVICE}/Dockerfile`, "COPY --from=dependencies --chown=node:node /app/purge-todos.js"),
	line(`${SERVICE}/vitest.config.mts`, '\t\t\t\t"src/migrate.ts",'),
	line(`${SERVICE}/vitest.config.mts`, '\t\t\t\t"src/purge-todos.ts",'),
	lines(`${SERVICE}/cloud-run.config.sh`, /^\t"(?:TODO_SERVICE_IAM_URL|TODO_SERVICE_REDIS_URI|MONGO_URI)=.*\n/gmu),
	...EXAMPLE_REFERENCES,
	...[
		"@gentlemans-stack/todo-contracts",
		"@gentlemans-stack/todo-model",
		"@orpc/client",
		"@orpc/contract",
		"@orpc/tanstack-query",
	].map((name) => dependency(ui("package.json"), name)),
	text(ui("package.json"), /\n\s*\{\n\s*"env": "VITE_TODO_SERVICE_URL"\n\s*\},/u, ""),
	reference(ui("tsconfig.app.json"), "todo-contracts"),
	reference(ui("tsconfig.app.json"), "todo-model"),
	text(ui("src/routes/__root.tsx"), /^.*VITE_TODO_SERVICE_URL.*\n/mu, ""),
	text(ui("src/lib/observability.ts"), /^const TODO_SERVICE_URL = .*\n/mu, ""),
	text(ui("src/lib/observability.ts"), "apiOrigins: [TODO_SERVICE_URL]", "apiOrigins: []"),
	text(ui("src/features/design/sidebar-sample.tsx"), "ChevronsUpDown, Languages, ListTodo,", "ChevronsUpDown, House, Languages,"),
	text(ui("src/features/design/sidebar-sample.tsx"), 'tooltip="Todos"', 'tooltip="Home"'),
	text(ui("src/features/design/sidebar-sample.tsx"), "<ListTodo />", "<House />"),
	text(ui("src/features/design/sidebar-sample.tsx"), "<span>Todos</span>", "<span>Home</span>"),
	lines(".env.example", /^# Todo service\n(?:TODO_SERVICE_.*\n)+\n?/mu),
	text(".env.example", /^# Todo UI \(defaults.*\nVITE_TODO_SERVICE_URL=.*\n\n?/mu, ""),
	text(".env.example", "organization/todo-service", "organization/api-service"),
	lines(".github/workflows/_verify.yml", /^ {6}# todo-service needs Redis.*\n/mu),
	lines(".github/workflows/deploy-cloud-run.yml", /^ +(?:VITE_)?TODO_SERVICE_[A-Z_]+: .*\n/gmu),
	// Nothing to migrate without a database.
	text(`${SERVICE}/cloud-run.config.sh`, /^# Runs migrate\.js.*\nSERVICE_MIGRATE=true\n/mu, ""),
	lines(ui("cloud-run.config.sh"), /^.*(?:todo-service|TODO_SERVICE).*\n/gmu),
	text(".github/workflows/deploy-cloud-run.yml", "default: todo-service", "default: api-service"),
	text("LOCAL_INFRA/docker-compose.yml", "redis/acl.d/10-todo-service.acl", "LOCAL_INFRA/README.md"),
	text(
		"LOCAL_INFRA/README.md",
		/\[`redis\/acl\.d\/10-todo-service\.acl`\]\(redis\/acl\.d\/10-todo-service\.acl\), e\.g\./u,
		"the others, e.g."
	),
];

const webEdits = [
	// Nothing to share a cookie with, and no address of a sign-in service.
	text(ui("cloud-run.config.sh"), /^# The sign-in cookie[\s\S]*?^# set:\n(?:# {3}.*\n)+/mu, ""),
	lines(ui("cloud-run.config.sh"), /^.*IAM_SERVICE.*\n/gmu),
	text(ui("package.json"), /\n\s*\{\n\s*"env": "VITE_IAM_SERVICE_URL"\n\s*\},/u, ""),
	text(
		ui("src/features/design/sidebar-sample.tsx"),
		/\n\t+<DropdownMenuSeparator \/>\n\t+<DropdownMenuItem>\n\t+<LogOut \/>\n\t+Sign out\n\t+<\/DropdownMenuItem>/u,
		""
	),
	text(ui("src/features/design/sidebar-sample.tsx"), / LogOut,|\n\tLogOut,/u, ""),
	...[
		"@better-auth/passkey",
		"@gentlemans-stack/audit-model",
		"@gentlemans-stack/workspace-contracts",
		"@gentlemans-stack/workspace-model",
		"better-auth",
		"qrcode.react",
	].map((name) => dependency(ui("package.json"), name)),
	...["audit-model", "workspace-contracts", "workspace-model"].map((name) => reference(ui("tsconfig.app.json"), name)),
	text(ui("src/routes/__root.tsx"), /^.*VITE_IAM_SERVICE_URL.*\n/mu, ""),
	text(ui("src/routes/__root.tsx"), "the two API origins", "the API origin"),
	text(
		ui("src/routes/__root.tsx"),
		"A todo list demonstrating the boilerplate's contract-domain-service-ui wiring.",
		"Gentleman's Stack web app."
	),
	text(ui("src/routes/__root.tsx"), '{ title: "Todo" }', '{ title: "Gentleman\'s Stack" }'),
	text(ui("src/lib/observability.ts"), /^const IAM_SERVICE_URL = .*\n/mu, ""),
	text(
		ui("src/router.tsx"),
		/or failed because the server\n\t\/\/ has no session cookie, would be/u,
		"or failed on the server,\n\t// would be"
	),
	text(ui("src/features/design/sidebar-sample.tsx"), 'tooltip="Admin"', 'tooltip="Reports"'),
	text(ui("src/features/design/sidebar-sample.tsx"), "<span>Admin</span>", "<span>Reports</span>"),
	text("apps/email-templates/src/email-layout.tsx", "you have an account with {brandName}", "you use {brandName}"),
	text("apps/email-templates/src/emails/welcome.tsx", "Your account is ready.", "Good to have you here."),
	text(ui("src/lib/observability.ts"), "[IAM_SERVICE_URL, TODO_SERVICE_URL]", "[TODO_SERVICE_URL]"),
	text(ui("src/lib/observability.ts"), "Only the two API origins get", "Only the API origin gets"),
	text("apps/email-templates/src/index.ts", /^export .*\.\/emails\/invitation.*\n/mu, ""),
	text("apps/email-templates/src/index.ts", /^export .*reset-password.*\n/mu, ""),
	text("apps/email-templates/src/index.ts", /^export .*verify-email.*\n/mu, ""),
	text("apps/email-templates/README.md", ", password reset, email verification and invitation emails", " emails"),
	bullet("apps/email-templates/README.md", "- `InvitationEmail`"),
	bullet("apps/email-templates/README.md", "- `ResetPasswordEmail`"),
];

/** Every dependency of the projects that go or shrink; the ones something else still lists are kept. */
const candidatesOf = (root, projects) =>
	projects.flatMap((dir) => {
		const file = join(root, dir, "package.json");
		if (!existsSync(file)) {
			return [];
		}
		const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync(file, "utf8"));
		return Object.keys({ ...dependencies, ...devDependencies }).filter((name) => !name.startsWith("@gentlemans-stack/"));
	});

/**
 * The plan for `--no-sign-in`. It takes the place of the `--drop-example` list too, since nearly every file that list edits
 * goes or is replaced here. Read before anything is written: the templates are deleted with `scripts/`.
 */
export const signInPlan = ({ dropExample, root }) => {
	const templates = { ...readFolder(root, "web"), ...readFolder(root, dropExample ? "bare" : "example") };
	// The new service is written after the shared scripts were swapped; see `toApiService`.
	const files = Object.fromEntries(Object.entries(templates).filter(([file]) => !file.startsWith(`${API}/`)));
	if (dropExample) {
		const index = ui("src/routes/dashboard/index.tsx");
		files[index] = readFileSync(join(root, index), "utf8").replace(TODOS, "/dashboard/home");
		files[ui("src/routeTree.gen.ts")] = files[ui("src/routeTree.gen.ts")].replace(/Todos/gu, "Home").replace(/todos/gu, "home");
		files[ui("src/routes/dashboard/home.tsx")] = HOME_ROUTE;
	}
	const created = new Set([ui("src/routes/dashboard/home.tsx")]);
	const replaced = Object.keys(files).filter((file) => !(created.has(file) || NEW_FILES.has(file)));
	return {
		candidates: candidatesOf(root, [...SIGN_IN_PACKAGES, SERVICE, UI, ...(dropExample ? EXAMPLE_REMOVED : [])]),
		edits: [
			...configEdits,
			...workflowEdits,
			...skillEdits,
			...webEdits,
			...(dropExample ? bareEdits : exampleEdits),
			messages("de", dropExample),
			messages("en", dropExample),
		],
		files,
		paths: [
			...REMOVED,
			`${SKILLS}/service-handler-tests/references`,
			...(dropExample
				? [...EXAMPLE_REMOVED, ui("src/features/todos"), ui("src/lib/orpc.ts"), ui("src/routes/dashboard/todos.tsx"), ...NOT_IN_API]
				: []),
			...PURGE_FILES,
			...replaced,
		],
	};
};

const rename = (content) => content.replaceAll("todo-service", "api-service").replaceAll("TODO_SERVICE", "API_SERVICE");

/**
 * Turns what `signInPlan` left of `todo-service` into `api-service`: its build, container and deploy configuration under the
 * new name. Runs after the shared scripts were swapped, so
 * the commands it copies are the project's. `templates` come from `apiTemplates`.
 */
export const toApiService = ({ root, templates }) => {
	renameSync(join(root, SERVICE), join(root, API));
	const read = (file) => readFileSync(join(root, file), "utf8");
	const write = (file, content) => {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		writeFileSync(join(root, file), content);
	};
	for (const file of [
		"Dockerfile",
		"cloud-run.config.sh",
		"package.json",
		"src/instrument.ts",
		"tsconfig.json",
		"vitest.config.mts",
	]) {
		write(`${API}/${file}`, rename(read(`${API}/${file}`)));
	}
	// An empty service is so small that the file only `node --require` runs would sink it below the coverage limit.
	write(
		`${API}/vitest.config.mts`,
		read(`${API}/vitest.config.mts`).replace('"src/main.ts"', '"src/instrument.ts", "src/main.ts"')
	);
	// `pnpm nx sync` fills the references in.
	const tsconfig = JSON.parse(read(`${API}/tsconfig.app.json`));
	write(`${API}/tsconfig.app.json`, `${JSON.stringify({ ...tsconfig, references: [] }, null, 2)}\n`);
	write("tsconfig.json", rename(read("tsconfig.json")));
	for (const file of [".claude/launch.json", ".vscode/launch.json"]) {
		write(file, rename(read(file)));
	}
	for (const [file, content] of Object.entries(templates)) {
		write(file, content);
	}
};

export const apiTemplates = (root) =>
	Object.fromEntries(Object.entries(readFolder(root, "bare")).filter(([file]) => file.startsWith(`${API}/`)));

const SIGN_IN =
	/(?<![a-z])iam(?![a-z])|auth-iam|better[-_ ]?auth|workspace[-_](?:model|contracts|domain)|audit[-_](?:model|domain)|E2E_PASSWORD|mailpit|passkey|\bworkspaceId\b|\bsign(?:ed|s)?[- ]?(?:in|out|up)\b(?! (?:in )?to (?:GitHub|Google))/iu;
/**
 * What may still match in a project without sign-in: trail's files, what every project copies whole (the design system and
 * the token fonts), the settings of the lockfile and the pages that say sign-in is missing.
 */
const MAY_NAME_SIGN_IN = [/^\.trail\//u, /^ui-libs\//u, /^pnpm-lock\.yaml$/u, /^gentlemans-stack\.config\.json$/u];
/** Sentences that say there is no sign-in. */
const SAYS_THERE_IS_NONE = /(?:Nobody signs in|nobody signs in|no sign-in|without sign-in|Adding sign-in)/u;

/** `file:line` of each mention of sign-in or workspaces among `files` that a project without them should not have. */
export const signInReferences = ({ files, root }) =>
	files
		.filter((file) => !MAY_NAME_SIGN_IN.some((pattern) => pattern.test(file)))
		.flatMap((file) => {
			const content = readFileSync(join(root, file), "utf8");
			if (content.includes("\0")) {
				return [];
			}
			return content
				.split("\n")
				.flatMap((row, index) =>
					SIGN_IN.test(row) && !SAYS_THERE_IS_NONE.test(row) ? [`${file}:${index + 1}: ${row.trim().slice(0, 100)}`] : []
				);
		});
