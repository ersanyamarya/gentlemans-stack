/**
 * What the app product changes in the Flutter app and its website: whether people can use the app without signing in, and,
 * with `--drop-example`, everything about todos. The app keeps sign-in, workspaces, settings and the sync engine, and the
 * site keeps its account pages. The todo services and packages are lib/example.mjs's.
 *
 * The tests that were mostly about todos are replaced by the ones in templates/app-no-example/, which test workspaces.
 *
 * A listed path or text that is missing fails the run, so the list cannot go stale.
 *
 * Used by: `init-project.mjs`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { line, lines, text } from "./plan.mjs";

const APP = "apps/todo-mobile";
const SITE = "apps/todo-site";
const TEMPLATES = "scripts/project/templates/app-no-example";

const app = (file) => `${APP}/${file}`;
const site = (file) => `${SITE}/${file}`;

/** The setting the app was made with; the stack's own app allows guests. */
export const guestPlan = (allowGuests) => ({
	candidates: [],
	edits: allowGuests
		? []
		: [text(app("lib/core/config/guest_config.dart"), "const allowGuests = true;", "const allowGuests = false;")],
	paths: [],
});

/** `"key": "value"` in a translation file, set to `value`. */
const setText = (file, key, value) =>
	text(file, new RegExp(`^(?<name>\\s*"${key}": ).*?(?<comma>,?)$`, "mu"), `$<name>"${value}"$<comma>`);

const TODOS_TEXTS = /^\t"todos": \{\n[\s\S]*?^\t\},\n/mu;
const TODO_CHANGES = /^\t\t\t"(?:create|update|delete)Todo": .*\n/gmu;
const ONBOARDING_TEXT = /^(?<name>\t+"text": )".*(?:todos|Aufgaben).*"$/mu;

const appTexts = (locale, { atOnce, child1, childMany, deleted, later, onboarding, workspaceDelete }) => {
	const file = app(`assets/translations/${locale}.json`);
	return [
		text(file, TODOS_TEXTS, ""),
		lines(file, TODO_CHANGES),
		setText(file, "deleteMessage", workspaceDelete),
		setText(file, "discardChildOne", child1),
		setText(file, "discardChildMany", childMany),
		setText(file, "later", later),
		setText(file, "atOnce", atOnce),
		setText(file, "deleted", deleted),
		text(file, ONBOARDING_TEXT, `$<name>"${onboarding}"`),
	];
};

const APP_EDITS = [
	// The app's code.
	line(app("lib/core/auth/api_clients.dart"), "import 'package:todo_mobile/data/api/todo/todo_api.dart';"),
	text(app("lib/core/auth/api_clients.dart"), "IAM and todo-service clients, each on its own Dio", "IAM client, on its own Dio"),
	text(app("lib/core/auth/api_clients.dart"), /^ {4}todo = TodoApi\(dio\(config\.todoBaseUrl\)\);\n/mu, ""),
	text(app("lib/core/auth/api_clients.dart"), /^ {2}late final TodoApi todo;\n/mu, ""),
	line(app("lib/core/providers.dart"), "import 'package:todo_mobile/data/api/todo/todo_api.dart';"),
	text(app("lib/core/providers.dart"), /^final todoApiProvider = Provider<TodoApi>\(\n[\s\S]*?^\);\n/mu, ""),
	line(app("lib/main.dart"), "import 'package:todo_mobile/features/todos/todo_record.dart';"),
	text(app("lib/main.dart"), /^ +todoBaseUrl: config\.todoBaseUrl,\n/mu, ""),
	text(app("lib/main.dart"), /^ +todoRecordType\(container\.read\(todoApiProvider\)\),\n/mu, ""),
	// The services' addresses.
	text(app("lib/core/config/api_config.dart"), " (and `TODO_BASE_URL`)", ""),
	lines(app("lib/core/config/api_config.dart"), /^ +required this\.todoBaseUrl,\n/gmu),
	text(app("lib/core/config/api_config.dart"), /^ +todoOverride: pick\(\n[\s\S]*?^ +\),\n/mu, ""),
	text(app("lib/core/config/api_config.dart"), /^ +required String todoOverride,\n/mu, ""),
	text(
		app("lib/core/config/api_config.dart"),
		/^ +todoBaseUrl: todoOverride\.isNotEmpty\n[\s\S]*?'http:\/\/\$host:\$todoPort\/api',\n/mu,
		""
	),
	text(
		app("lib/core/config/api_config.dart"),
		"The local ports of iam-service and todo-service.",
		"The local port of iam-service."
	),
	text(app("lib/core/config/api_config.dart"), /^ +static const todoPort = 33002;\n/mu, ""),
	text(app("lib/core/config/api_config.dart"), /^ +final String todoBaseUrl;\n/mu, ""),
	text(app("lib/core/config/build_config.dart"), /^ +required String todoBaseUrl,\n/mu, ""),
	text(app("lib/core/config/build_config.dart"), /^ +'TODO_BASE_URL': todoBaseUrl,\n/mu, ""),
	text(app("lib/core/config/build_config.dart"), "the two services are not", "the sign-in service is not"),
	text(app("tool/check_build_config.dart"), /^ +todoBaseUrl: pick\('TODO_BASE_URL'\),\n/mu, ""),
	text(app("env/.env.example"), /^# todo-service .*\nTODO_BASE_URL=\n\n/mu, ""),
	text(app("cloud-run.config.sh"), "IAM_SERVICE_TRUSTED_ORIGINS and TODO_SERVICE_TRUSTED_ORIGINS", "IAM_SERVICE_TRUSTED_ORIGINS"),
	lines(app("cloud-run.config.sh"), /^.*TODO_BASE_URL.*\n/gmu),
	// The generated client and what makes it.
	text(app("swagger_parser.yaml"), "IAM and todo-service REST clients", "IAM REST client"),
	text(app("swagger_parser.yaml"), "re-fetches both schemas first", "re-fetches the schema first"),
	text(app("swagger_parser.yaml"), /^ {4}todo:\n(?: {6}.*\n|\n)*(?! {4})/mu, ""),
	// Routes and screens.
	text(app("lib/core/router/app_routes.dart"), /^ {2}static const todos = '\/workspaces\/:id\/todos';\n/mu, ""),
	text(app("lib/core/router/app_routes.dart"), /\n\/\/\/ The location of one workspace's todo list[\s\S]*?toString\(\);\n/u, ""),
	line(app("lib/core/router/app_router.dart"), "import 'package:easy_localization/easy_localization.dart';"),
	line(app("lib/core/router/app_router.dart"), "import 'package:todo_mobile/features/todos/todos_screen.dart';"),
	text(
		app("lib/core/router/app_router.dart"),
		/^(?<indent> +)GoRoute\(\n +path: AppRoutes\.todos\.substring\(1\),\n[\s\S]*?^\k<indent>\),\n/mu,
		""
	),
	text(
		app("lib/features/workspaces/workspaces_screen.dart"),
		/^ +\/\/ The server's id stays the same after a reload on the web\.\n +onTap: \(\) => context\.go\(\n +todosLocation\(id: row\.serverId \?\? row\.id, name: name\),\n +\),\n/mu,
		`                    onTap: role != null && !row.gone && row.serverId != null
                        ? () => context.go(membersLocation(row.serverId!))
                        : null,
`
	),
	text(app("lib/features/workspaces/workspaces_screen.dart"), "Deletes the workspace and its todos,", "Deletes the workspace,"),
	text(app("lib/features/workspaces/workspace_role.dart"), /\nbool canChangeTodos[\s\S]*$/u, ""),
	// The list of changes.
	text(
		app("lib/features/sync/changes_screen.dart"),
		/^ {2}bool get _todo => entry\.type == 'todos';\n {2}String get _field => _todo \? 'title' : 'name';\n/mu,
		"  String get _field => 'name';\n"
	),
	text(
		app("lib/features/sync/changes_screen.dart"),
		/^ {4}if \(!_todo && entry\.type != 'workspaces'\) \{\n(?<record>[\s\S]*?^ {4}\}\n)^ {4}return switch \(\(_kind, _todo\)\) \{\n[\s\S]*?^ {4}\};\n/mu,
		`    if (entry.type != 'workspaces') {
$<record>    return context.tr(switch (_kind) {
      ChangeKind.create => 'changes.kinds.createWorkspace',
      ChangeKind.update => 'changes.kinds.updateWorkspace',
      ChangeKind.delete => 'changes.kinds.deleteWorkspace',
    }, namedArgs: names);
`
	),
	text(
		app("lib/features/sync/changes_screen.dart"),
		/^ {2}String _words\(BuildContext context, Map<String, Object\?> fields\) => \[\n[\s\S]*?\]\.join\(', '\);\n/mu,
		"  String _words(BuildContext context, Map<String, Object?> fields) =>\n      fields[_field] as String? ?? '';\n"
	),
	text(
		app("lib/features/sync/changes_screen.dart"),
		"context.tr(_todo ? 'todos.titleLabel' : 'common.name')",
		"context.tr('common.name')"
	),
	text(app("lib/features/sync/changes_screen.dart"), "maxLength: _todo ? 500 : 100,", "maxLength: 100,"),
	text(app("lib/features/sync/changes_screen.dart"), /^ +'todos' => 'todos\.edit',\n/mu, ""),
	text(app("lib/features/sync/changes_screen.dart"), "takes its todos along", "takes what is in it along"),
	// Texts.
	...appTexts("en", {
		atOnce: "Your account is erased at once and for good, with your workspaces that nobody else is in. It cannot be restored.",
		child1: "1 unsent change in it is lost.",
		childMany: "{count} unsent changes in it are lost.",
		deleted: "Deleted with everything in it",
		later:
			"You can restore the account for {days} days by signing in again. After {date} it is erased for good, with your workspaces that nobody else is in.",
		onboarding: "Make a workspace and invite the people you work with.",
		workspaceDelete: "“{name}” and everything in it is deleted for every member.",
	}),
	...appTexts("de", {
		atOnce:
			"Dein Konto wird sofort und endgültig gelöscht, zusammen mit deinen Arbeitsbereichen ohne weitere Mitglieder. Du kannst es nicht wiederherstellen.",
		child1: "1 nicht gesendete Änderung darin geht verloren.",
		childMany: "{count} nicht gesendete Änderungen darin gehen verloren.",
		deleted: "Wird mit allem darin gelöscht",
		later:
			"Du kannst das Konto {days} Tage lang wiederherstellen, indem du dich erneut anmeldest. Nach dem {date} wird es endgültig gelöscht, zusammen mit deinen Arbeitsbereichen ohne weitere Mitglieder.",
		onboarding: "Lege einen Arbeitsbereich an und lade die Menschen ein, mit denen du arbeitest.",
		workspaceDelete: "„{name}“ und alles darin wird für alle Mitglieder gelöscht.",
	}),
	text(app("web/index.html"), "Workspaces and todos, on the web.", "Workspaces, on the web."),
	text(app("web/manifest.json"), "Workspaces and todos, on the web.", "Workspaces, on the web."),
	// Screenshots and store pictures.
	text(app("capture.yaml"), /^ {2}- \{ name: todos, .*\n/mu, ""),
	text(app("brand-assets.config.json"), '"brandName": "Todo"', '"brandName": "Gentleman\'s Stack"'),
	text(
		app("brand-assets.config.json"),
		'"title": "Plan the day\\n*one list at a time.*",\n    "screens": [\n      "home",\n      "todos"\n    ]',
		'"title": "Work together\\n*in one place.*",\n    "screens": [\n      "home",\n      "members"\n    ]'
	),
	text(
		app("brand-assets.config.json"),
		'"body": "Add tasks, check them off, and see what is left, on every device."',
		'"body": "One place for your team, on every device."'
	),
	text(
		app("brand-assets.config.json"),
		'"title": "Plan the day\\n*one list at a time.*",\n        "screen": "home"',
		'"title": "Work together\\n*in one place.*",\n        "screen": "home"'
	),
	text(app("brand-assets.config.json"), /^ {6}\{\n {8}"body": "Type a task[\s\S]*?^ {6}\},\n/mu, ""),
	text(app("brand-assets.config.json"), "work from the same list", "work together"),
	text(app("brand-assets.config.json"), "Share a list,\\n*plan together.*", "Invite your team,\\n*work together.*"),
	text(app("brand-assets.config.json"), "Plan the day, one list at a time.", "Work together in one place."),
	text(app("brand-assets.config.json"), /^ {6}\{ "device": "iphone", "width": 640, "screen": "todos" \},\n/mu, ""),
	text(
		app("integration_test/demo_data.dart"),
		/^ {4}\.\.on\(\n {6}'GET',\n {6}'\/',\n {6}FakeReply\(\n {8}200,\n {8}todoPageJson\([\s\S]*?^ {4}\)\n(?= {4}\.\.on\()/mu,
		""
	),
	// The README's commands and the rules.
	lines(app("README.md"), /^pnpm nx serve todo-service.*\n/gmu),
	text(app("README.md"), / --dart-define=TODO_BASE_URL=\S+/gu, ""),
	text(app("CLAUDE.md"), "`IAM_BASE_URL` and `TODO_BASE_URL`", "`IAM_BASE_URL`"),
	// Tests.
	lines(app("test/support/test_app.dart"), /^import 'package:todo_mobile\/features\/todos\/todo_record\.dart';\n/gmu),
	text(app("test/support/test_app.dart"), /^ +todoBaseUrl: 'http:\/\/todo\.test\/api',\n/mu, ""),
	text(app("test/support/test_app.dart"), "one workspace with no todos unless", "one workspace unless"),
	text(app("test/support/test_app.dart"), /^ +\.\.on\('GET', '\/', FakeReply\(200, todoPageJson\(\[\]\)\)\)\n/mu, ""),
	text(app("test/support/test_app.dart"), /^ +todoRecordType\(container\.read\(todoApiProvider\)\),\n/mu, ""),
	text(app("test/support/test_app.dart"), "types: ['workspaces', 'todos'],", "types: ['workspaces'],"),
	text(app("test/support/fake_api.dart"), /\nMap<String, Object\?> todoJson\([\s\S]*?(?=\n(?:\/\/\/|Map<|class |[A-Z]))/u, ""),
	text(
		app("test/support/fake_api.dart"),
		/\nMap<String, Object\?> todoPageJson\([\s\S]*?(?=\n(?:\/\/\/|Map<|class |[A-Z])|$(?![\s\S]))/u,
		""
	),
	lines(app("test/api_config_test.dart"), /^ +String todo = '',\n|^ +todoOverride: todo,\n/gmu),
	text(app("test/api_config_test.dart"), /^ +expect\(\n? *[^;]*?\.todoBaseUrl,?\n? *[^;]*?\);\n/gmu, ""),
	lines(app("test/api_config_test.dart"), /^ +'TODO_BASE_URL': ' ',\n/gmu),
	lines(app("test/auth_controller_test.dart"), /^ +todoBaseUrl: .*\n/gmu),
	lines(app("test/auth_interceptor_test.dart"), /^ +todoBaseUrl: .*\n/gmu),
	lines(app("test/auth_sign_in_method_test.dart"), /^ +todoBaseUrl: .*\n/gmu),
	text(app("test/auth_interceptor_test.dart"), "to IAM and todo-service", "to IAM"),
	text(
		app("test/auth_interceptor_test.dart"),
		/^ +\.\.on\('GET', '\/', FakeReply\(200, todoPageJson\(\[\]\)\)\);\n/mu,
		"      ..on('GET', '/workspaces', const FakeReply(200, <Object?>[]));\n"
	),
	text(
		app("test/auth_interceptor_test.dart"),
		"await clients.todo.api.list(workspaceId: 'w1');\n\n    expect",
		"await clients.iam.api.workspacesListMine();\n\n    expect"
	),
	text(app("test/auth_interceptor_test.dart"), "['iam.test', 'todo.test']", "['iam.test', 'iam.test']"),
	text(
		app("test/auth_interceptor_test.dart"),
		"http.on('GET', '/', const FakeReply(401,",
		"http.on('GET', '/workspaces', const FakeReply(401,"
	),
	text(
		app("test/auth_interceptor_test.dart"),
		/clients\.todo\.api\.list\(workspaceId: 'w1'\)/gu,
		"clients.iam.api.workspacesListMine()"
	),
	lines(app("test/build_config_test.dart"), /^ +(?:todoBaseUrl: .*|'TODO_BASE_URL': .*),\n/gmu),
	lines(app("test/account_deletion_test.dart"), /^ +\.\.on\('GET', '\/', FakeReply\(200, todoPageJson\(\[\]\)\)\)\n/gmu),
	text(app("test/account_deletion_test.dart"), "Deleted with its todos", "Deleted with everything in it"),
	text(app("test/demo_mode_test.dart"), "['home', 'todos', 'members', 'settings']", "['home', 'members', 'settings']"),
	lines(app("test/demo_mode_test.dart"), /^ +'todos': \[.*\],\n/gmu),
	text(app("test/guest_test.dart"), /^ +expect\(go\('\/workspaces\/1\/todos'\), isNull\);\n/mu, ""),
	text(app("test/guest_test.dart"), "a guest makes workspaces and todos, and none are sent", "what a guest makes is not sent"),
	text(
		app("test/guest_test.dart"),
		/^ +await _tap\(tester, find\.text\('Home'\)\);\n +await _tap\(tester, find\.text\('New todo'\)\);\n +await _enter\(tester, 'Water the plants'\);\n\n +expect\(find\.text\('Water the plants'\), findsOneWidget\);\n/mu,
		""
	),
	text(app("test/guest_test.dart"), "expect(app.sync.unsent, 2);", "expect(app.sync.unsent, 1);"),
	// The pages under a workspace are now its members.
	text(app("test/web_screens_test.dart"), /todosLocation\(id: 'w1', name: 'Acme'\)/u, "membersLocation('w1')"),
	text(app("test/web_screens_test.dart"), /final todos = /u, "final page = "),
	text(app("test/web_screens_test.dart"), /\btodos\.(?=path|toString)/gu, "page."),
	text(app("test/web_screens_test.dart"), /uri: todos\)/u, "uri: page)"),
	text(app("test/web_screens_test.dart"), /^ {2}testWidgets\('a reload of a todo page[\s\S]*?^ {2}\}\);\n\n/mu, ""),
	text(
		app("test/german_screens_test.dart"),
		/^ +\/\/ The choice is the app's, so a page opened later in German too\.\n +app\.router\.go\(todosLocation[\s\S]*?findsOneWidget,\n +\);\n\n/mu,
		""
	),
	line(app("test/german_screens_test.dart"), "import 'support/fake_api.dart';"),
	// A tapped workspace opens its members.
	text(app("test/layout_shell_test.dart"), /_title\('Acme'\)/gu, "_title('Members')"),
	text(app("test/german_screens_test.dart"), "the workspaces, todos and design tokens", "the workspaces and design tokens"),
];

/** The site's text keys, in one language. */
const siteTexts = (locale, values) =>
	Object.entries(values).map(([key, value]) => setText(site(`messages/${locale}.json`), key, value));

const SITE_EDITS = [
	...siteTexts("en", {
		app_name: "Gentleman's Stack",
		feature_offline_description:
			"Your work is kept on your device, so you can work without a connection. Changes sync when you are back online.",
		home_description: "A simple app for you and the people you work with.",
		home_title: "Work together in one place.",
		outcome_deleted: "Nobody else is in it. It is deleted with everything in it.",
	}),
	...siteTexts("de", {
		app_name: "Gentleman's Stack",
		feature_offline_description:
			"Deine Arbeit liegt auf deinem Gerät, du kannst also ohne Verbindung arbeiten. Änderungen werden synchronisiert, sobald du wieder online bist.",
		home_description: "Eine einfache App für dich und die Menschen, mit denen du arbeitest.",
		home_title: "Arbeitet an einem Ort zusammen.",
		outcome_deleted: "Niemand sonst ist darin. Er wird mit allem darin gelöscht.",
	}),
	lines(site("messages/en.json"), /^ +"picture_todos": .*\n/gmu),
	lines(site("messages/de.json"), /^ +"picture_todos": .*\n/gmu),
	text(site("src/features/landing/pictures.ts"), /^\t\{ caption: m\.picture_todos, screen: "todos" \},\n/mu, ""),
	text(site("src/features/pages.spec.tsx"), "toHaveLength(6)", "toHaveLength(4)"),
	text(site("src/features/pages.spec.tsx"), "/shots/iphone-todos-dark.webp", "/shots/iphone-home-dark.webp"),
	text(
		site("src/features/legal/privacy.ts"),
		"the daily `purge-accounts` job of iam-service and `purge-todos` job of todo-service must both be scheduled, and the",
		"the daily `purge-accounts` job of iam-service must be scheduled, and the"
	),
	...[
		["Deine Inhalte: Todos, Arbeitsbereiche,", "Deine Inhalte: Arbeitsbereiche,"],
		["eine Kopie deiner Todos, deine Einstellungen", "eine Kopie deiner Inhalte, deine Einstellungen"],
		["bleiben deine Todos auf dem Gerät", "bleiben deine Inhalte auf dem Gerät"],
		["In ein Todo kannst du aber", "In die App kannst du aber"],
		[", samt ihren Todos,", ", samt ihren Inhalten,"],
		["Bestehen bleiben: Todos in Arbeitsbereichen", "Bestehen bleiben: Inhalte in Arbeitsbereichen"],
		["Your content: todos, workspaces,", "Your content: workspaces,"],
		["a copy of your todos, your settings", "a copy of your content, your settings"],
		["your todos stay on the device", "your content stays on the device"],
		["A todo can hold any text", "The app can hold any text"],
		[" together with their todos,", " together with their content,"],
		["What stays: todos in workspaces", "What stays: content in workspaces"],
	].map(([from, to]) => text(site("src/features/legal/privacy.ts"), from, to)),
	text(
		site("src/features/legal/terms.ts"),
		"Mit der App verwaltest du Todos, allein oder",
		"Mit der App arbeitest du, allein oder"
	),
	text(site("src/features/legal/terms.ts"), "The app manages todos, on your own or", "The app is for working on your own or"),
];

const template = (root, name) => readFileSync(join(root, TEMPLATES, name), "utf8");

/** The app product without its example. `root` is the stack download, which still has the templates. */
export const appWithoutExamplePlan = (root) => ({
	candidates: [],
	edits: [...APP_EDITS, ...SITE_EDITS],
	files: {
		[app("integration_test/web_test.dart")]: template(root, "web_test.dart"),
		[app("test/changes_test.dart")]: template(root, "changes_test.dart"),
		[app("test/workspaces_test.dart")]: template(root, "workspaces_test.dart"),
		[app("test_driver/web_test.dart")]: readFileSync(join(root, app("test_driver/web_test.dart")), "utf8").replace(
			"report['todos']",
			"report['page']"
		),
	},
	paths: [
		app("lib/data/api/todo"),
		app("lib/features/todos"),
		app("schemes/todo.json"),
		app("test/sync/fake_backend.dart"),
		app("test/sync/spec_test.dart"),
		app("test/workspaces_todos_test.dart"),
		site("public/shots/iphone-todos-dark.webp"),
		site("public/shots/iphone-todos-light.webp"),
	],
});
