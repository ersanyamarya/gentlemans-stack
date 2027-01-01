/**
 * What `--drop-example` takes out of a project: the todo service and its packages (`sharedExamplePlan`) and, in a project that
 * keeps the React app, the todo route, feature folder, messages, navigation entry and tests (`examplePlan`). The dashboard gets
 * a neutral first page; the sign-in, workspace, account and admin pages stay. The app product has no React app; lib/app.mjs
 * takes the todos out of its Flutter app and site.
 *
 * A listed path or text that is missing fails the run, so the list cannot go stale.
 *
 * Used by: `init-project.mjs`.
 */
import { line, lines, mergePlans, text } from "./plan.mjs";

const UI = "apps/todo-ui";
const TODOS_PATH = /\/dashboard\/todos/gu;
const ESCAPED_TODOS_PATH = /%2Fdashboard%2Ftodos/gu;

const ui = (file) => `${UI}/${file}`;
const toHome = (file) => text(ui(file), TODOS_PATH, "/dashboard/home");

export const HOME_ROUTE = `import { createFileRoute } from "@tanstack/react-router";
import { House } from "lucide-react";
import { PageHeader } from "../../features/dashboard/page-header";
import { m } from "../../paraglide/messages.js";

const HomePage = () => <PageHeader description={m.home_intro()} title={m.home_title()} />;

// A new dashboard page is one route file like this one: \`staticData.nav\` puts it in the sidebar.
export const Route = createFileRoute("/dashboard/home")({
	component: HomePage,
	staticData: { title: () => m.nav_home(), nav: { icon: House, label: () => m.nav_home(), order: 10 } },
});
`;

const CAPTURE_SEED = `/**
 * Makes the demo user and a workspace through iam-service. Then it serves the user's session cookie on localhost, so that
 * every browser can sign in without using up the sign-in rate limit (5 a minute).
 *
 * Used by: \`capture.yaml\`, as a demo service after iam-service. \`session.js\` calls it from the page.
 */
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import path from "node:path";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

process.loadEnvFile(path.resolve(import.meta.dirname, "../../../.env"));

const IAM_URL = process.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";
const UI_URL = \`http://localhost:\${process.env.UI_PORT ?? 4200}\`;
const SESSION_PORT = 35_099;

// A made-up user of a database that is deleted before every run; the password opens nothing else.
const response = await fetch(\`\${IAM_URL}/api/auth/sign-up/email\`, {
	body: JSON.stringify({ email: "ava@example.com", name: "Ava Fischer", password: randomUUID() }),
	headers: { "content-type": "application/json", origin: UI_URL },
	method: "POST",
});
if (!response.ok) {
	throw new Error(\`Sign-up failed with HTTP \${response.status}.\`);
}
const cookies = response.headers.getSetCookie();
const headers = { cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; "), origin: UI_URL };
await createORPCClient(new RPCLink({ headers, url: \`\${IAM_URL}/rpc\` })).workspaces.create({ name: "Launch Week" });

createServer((_request, reply) => {
	reply.writeHead(204, {
		"access-control-allow-credentials": "true",
		"access-control-allow-origin": UI_URL,
		"set-cookie": cookies,
	});
	reply.end();
}).listen(SESSION_PORT, "localhost", () => process.stdout.write("demo data ready\\n"));
`;

const HOME_ANCHOR = /^(?= {2}"impersonation_stop":)/mu;
const TODOS_NAV = /^ {2}"nav_todos": .*\n/mu;
const TODO_MESSAGES = /^ {2}"todo_[a-z_]+": .*\n/gmu;
const value = (key) => new RegExp(`^(?<name> {2}"${key}": ).*$`, "mu");

/** Each message file loses the todo texts, gains the first page's and stops promising todos elsewhere. */
const messages = (locale, { create, intro, invite, remove, title }) => {
	const file = ui(`messages/${locale}.json`);
	return [
		line(file, '  "audit_action_todo_deleted":'),
		text(file, TODOS_NAV, `  "nav_home": "${title}",\n`),
		text(file, HOME_ANCHOR, `  "home_intro": "${intro}",\n  "home_title": "${title}",\n`),
		lines(file, TODO_MESSAGES),
		text(file, value("invite_ready_description"), `$<name>"${invite}",`),
		text(file, value("workspace_create_description"), `$<name>"${create}",`),
		text(file, value("ws_members_remove_description"), `$<name>"${remove}",`),
	];
};

/** The todo service and packages, in every project without the example. */
export const sharedExamplePlan = {
	candidates: [],
	edits: [
		text("models/audit-model/src/audit-model.ts", '\t"todo.deleted",\n', ""),
		text("models/audit-model/src/audit-model.ts", '\t"todo.deleted": ["title"],\n', ""),
		text("domains/audit-domain/src/audit.middleware.spec.ts", /todo\.deleted/gu, "workspace.renamed"),
		// Configuration.
		text(".env.example", /^# Todo service\n(?:TODO_SERVICE_.*\n)+\n?/mu, ""),
		text(".env.example", /^# Todo UI \(defaults.*\nVITE_TODO_SERVICE_URL=.*\n\n?/mu, ""),
		text(".env.example", "organization/todo-service", "organization/iam-service"),
		text(".github/workflows/_verify.yml", /^ {6}# todo-service needs Redis.*\n/mu, ""),
		text("LOCAL_INFRA/docker-compose.yml", "redis/acl.d/10-todo-service.acl", "redis/acl.d/20-iam-service.acl"),
		text("LOCAL_INFRA/README.md", /10-todo-service\.acl/gu, "20-iam-service.acl"),
		lines(".github/workflows/deploy-cloud-run.yml", /^ +(?:VITE_)?TODO_SERVICE_[A-Z_]+: .*\n/gmu),
	],
	paths: [
		"LOCAL_INFRA/redis/acl.d/10-todo-service.acl",
		"contracts/todo-contracts",
		"domains/todo-domain",
		"models/todo-model",
		"services/todo-service",
	],
};

const reactExamplePlan = {
	candidates: [],
	edits: [
		lines(ui("cloud-run.config.sh"), /^.*(?:todo-service|TODO_SERVICE).*\n/gmu),
		line(ui("package.json"), '    "@gentlemans-stack/todo-contracts":'),
		line(ui("package.json"), '    "@gentlemans-stack/todo-model":'),
		text(ui("package.json"), /\n\s*\{\n\s*"env": "VITE_TODO_SERVICE_URL"\n\s*\},/u, ""),
		text(ui("tsconfig.app.json"), /\n\s*\{\n\s*"path": "\.\.\/\.\.\/contracts\/todo-contracts\/tsconfig\.lib\.json"\n\s*\},/u, ""),
		text(ui("tsconfig.app.json"), /\n\s*\{\n\s*"path": "\.\.\/\.\.\/models\/todo-model\/tsconfig\.lib\.json"\n\s*\},/u, ""),
		...messages("de", {
			create: "Ein Arbeitsbereich enthält deine Daten und Mitglieder. Du wirst sein Eigentümer.",
			intro: "Hier beginnt dein Produkt. Neue Seiten liegen unter src/routes/dashboard.",
			invite: "Du wurdest in einen Arbeitsbereich eingeladen. Tritt bei, um seine Mitglieder zu sehen.",
			remove: "Die Person verliert den Zugriff auf diesen Arbeitsbereich und alles darin.",
			title: "Start",
		}),
		...messages("en", {
			create: "A workspace holds your data and members. You become its owner.",
			intro: "Your product starts here. New pages go under src/routes/dashboard.",
			invite: "You were invited to a workspace. Join it to see its members.",
			remove: "They lose access to this workspace and everything in it.",
			title: "Home",
		}),
		text(ui("src/routes/__root.tsx"), /^.*VITE_TODO_SERVICE_URL.*\n/mu, ""),
		text(
			ui("src/routes/__root.tsx"),
			"A todo list demonstrating the boilerplate's contract-domain-service-ui wiring.",
			"Gentleman's Stack web app."
		),
		text(ui("src/routes/__root.tsx"), '{ title: "Todo" }', '{ title: "Gentleman\'s Stack" }'),
		text(ui("src/lib/observability.ts"), /^const TODO_SERVICE_URL = .*\n/mu, ""),
		text(ui("src/lib/observability.ts"), "Only the two API origins get", "Only the API origin gets"),
		text(ui("src/lib/observability.ts"), "[IAM_SERVICE_URL, TODO_SERVICE_URL]", "[IAM_SERVICE_URL]"),
		text(ui("src/features/workspace-settings/activity-tab.tsx"), '\t"todo.deleted",\n', ""),
		text(ui("src/features/workspace-settings/activity-tab.tsx"), /^\t\t"todo\.deleted": .*\n/mu, ""),
		text(ui("src/features/design/sidebar-sample.tsx"), "ChevronsUpDown, Languages, ListTodo,", "ChevronsUpDown, House, Languages,"),
		text(ui("src/features/design/sidebar-sample.tsx"), 'tooltip="Todos"', 'tooltip="Home"'),
		text(ui("src/features/design/sidebar-sample.tsx"), "<ListTodo />", "<House />"),
		text(ui("src/features/design/sidebar-sample.tsx"), "<span>Todos</span>", "<span>Home</span>"),
		text(ui("src/routeTree.gen.ts"), /Todos/gu, "Home"),
		text(ui("src/routeTree.gen.ts"), /todos/gu, "home"),
		toHome("src/routes/dashboard/index.tsx"),
		toHome("src/routes/dashboard/invite.tsx"),
		toHome("src/features/recovery/verify-email.tsx"),
		// Its tests.
		toHome("src/features/recovery/recovery.spec.tsx"),
		toHome("src/lib/safe-redirect.spec.ts"),
		text(ui("src/routes/app.spec.tsx"), /^vi\.mock\("\.\.\/lib\/orpc", [\s\S]*?^\}\)\);\n\n/mu, ""),
		toHome("src/routes/app.spec.tsx"),
		text(ui("src/routes/app.spec.tsx"), ESCAPED_TODOS_PATH, "%2Fdashboard%2Fhome"),
		text(ui("src/routes/app.spec.tsx"), "redirects /dashboard to /dashboard/home", "redirects /dashboard to the home page"),
		text(ui("src/routes/app.spec.tsx"), "renders the todo list", "renders the home page"),
		text(ui("src/routes/app.spec.tsx"), /name: "Todos"/gu, 'name: "Home"'),
		text(
			ui("src/routes/app.spec.tsx"),
			'expect(screen.getByPlaceholderText("What needs doing?")).toBeTruthy();',
			'expect(screen.getByRole("heading", { name: "Home" })).toBeTruthy();'
		),
		text(ui("src/routes/app.spec.tsx"), /name: "Aufgaben"/gu, 'name: "Start"'),
		text(ui("src/routes/app.spec.tsx"), "lands on the todos", "lands on the home page"),
		text(ui("src/routes/dashboard-menu.spec.tsx"), /^vi\.mock\("\.\.\/lib\/orpc", [\s\S]*?^\}\)\);\n\n/mu, ""),
		toHome("src/routes/dashboard-menu.spec.tsx"),
		// The end-to-end tests.
		text(ui("playwright.config.ts"), "STORAGE_STATE, TODO_URL, UI_URL", "STORAGE_STATE, UI_URL"),
		text(
			ui("playwright.config.ts"),
			/^\/\*\*\n \* End-to-end tests[\s\S]*?\*\/\n/mu,
			`/**
 * End-to-end tests against real services: Mongo, Redis and Mailpit (\`pnpm infra:up\`), iam-service and todo-ui. Running
 * servers are reused; missing ones are started. Creating a workspace is limited to 30 per minute per IP, and the window lives
 * in Mongo, so it carries over between runs: keep the suite to a handful of workspaces. Traces, videos and the HTML report
 * stay off because they record the values typed into password fields. Retries stay at 0: IAM allows 5 sign-ups and 5
 * sign-ins per minute per IP.
 */
`
		),
		text(ui("playwright.config.ts"), /\t\t\{\n\t\t\tcommand: "pnpm nx serve todo-service",\n[\s\S]*?\n\t\t\},\n/u, ""),
		line(ui("e2e/env.ts"), "export const TODO_URL"),
		text(ui("e2e/cleanup.ts"), "IAM_URL, TODO_URL, UI_URL", "IAM_URL, UI_URL"),
		text(
			ui("e2e/cleanup.ts"),
			"as that account: its todos, then the workspaces it\n// owns",
			"as that account: the workspaces it\n// owns"
		),
		line(ui("e2e/cleanup.ts"), "type TodoPage = "),
		text(ui("e2e/cleanup.ts"), /^\/\*\* Deletes page after page[\s\S]*?^\};\n\n/mu, ""),
		text(
			ui("e2e/cleanup.ts"),
			/owned\.map\(async \(workspace\) => \{\n[\s\S]*?\n\t\t\}\)\n\t\);/u,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: TypeScript source, written as text
			'owned.map(async (workspace) =>\n\t\t\tok("delete workspace", await api.delete(`${IAM_URL}/api/workspaces/${workspace.id}`, { headers }))\n\t\t)\n\t);'
		),
		text(ui("e2e/global-teardown.ts"), "with its todos and workspaces", "with its workspaces"),
		text(ui("e2e/fixtures.ts"), "\\/dashboard\\/todos$", "\\/dashboard\\/home$"),
		text(ui("e2e/fixtures.ts"), "redirects to the todos page", "redirects to the home page"),
		toHome("e2e/accessibility.spec.ts"),
		text(ui("e2e/accessibility.spec.ts"), "the todo list has no", "the home page has no"),
		toHome("e2e/csp.spec.ts"),
		text(ui("e2e/login.spec.ts"), 'name: "Todo" }', 'name: "Home" }'),
		// Screenshots: one screen, and no journey, since there is nothing to do on an empty page.
		text(ui("capture.yaml"), /^ {4}- command: pnpm nx serve todo-service\n.*\n/mu, ""),
		text(ui("capture.yaml"), /^ {2}- name: todos\n[\s\S]*?(?=^devices:|^screens:|^[a-z]+:|(?![\s\S]))/mu, ""),
		text(
			ui("capture.yaml"),
			/^screens:\n/mu,
			"screens:\n  - name: home\n    open: /dashboard/home\n    steps:\n      - waitFor: { text: Launch Week }\n"
		),
		text(ui("capture.yaml"), /^journeys:\n[\s\S]*?(?=^[a-z]+:|(?![\s\S]))/mu, ""),
		// Its README.
		text(ui("README.md"), "Its index redirects to `/dashboard/todos`.", "Its index redirects to `/dashboard/home`."),
		text(
			ui("README.md"),
			/^\| `\/dashboard\/todos` \|.*$/mu,
			"| `/dashboard/home` | The first page after sign-in. It is empty: start your product here. |"
		),
		text(ui("README.md"), / todo-service calls send the same cookie \(`credentials: "include"`\)\./u, ""),
		line(ui("README.md"), "| `VITE_TODO_SERVICE_URL` |"),
		text(ui("README.md"), "`todo-service` (port 33002) and ", ""),
		text(ui("README.md"), /creating a todo are each limited[\s\S]*?not one\b/u, "is limited to 30 per minute per IP"),
		text(ui("README.md"), "with its todos and workspaces", "with its workspaces"),
		text(ui("README.md"), "recovery pages and the todo list", "recovery pages and the home page"),
	],
	files: {
		[ui("capture/seed.mjs")]: CAPTURE_SEED,
		[ui("src/routes/dashboard/home.tsx")]: HOME_ROUTE,
	},
	paths: [ui("e2e/todos.spec.ts"), ui("src/features/todos"), ui("src/lib/orpc.ts"), ui("src/routes/dashboard/todos.tsx")],
};

export const examplePlan = mergePlans(sharedExamplePlan, reactExamplePlan);
