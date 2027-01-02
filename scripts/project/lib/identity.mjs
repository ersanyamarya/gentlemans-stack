/**
 * What `init-project` removes for each sign-in method. The stack holds both; a project keeps the one of its product. For each identity:
 * the paths to delete, the edits (the one-line index files among them) and the dependencies that may now be unused.
 *
 * A listed path or text that is missing fails the run, so the list cannot go stale.
 *
 * Used by: `init-project.mjs`.
 */
import { applyPlan, dropSection, escapeRegex } from "./plan.mjs";
export const IDENTITIES = ["better-auth", "firebase"];
export const DEFAULT_IDENTITY = "better-auth";
/** The sign-in each product has. */
export const PRODUCT_IDENTITY = { app: "firebase", web: DEFAULT_IDENTITY };

const IAM = "services/iam-service";
const APP = "apps/todo-mobile";
/** Removes each line that names one of these keys, as in `package.json` or `pubspec.yaml`. */
const dropKeys = (file, keys) =>
	keys.map((key) => ({ file, from: new RegExp(`^[ \\t]*"?${escapeRegex(key)}"?:.*\\n`, "mu"), to: "" }));

/** Removes the lines from the one starting with `first` to the one starting with `last`. */
const dropBlock = (file, first, last) => ({
	file,
	from: new RegExp(`^${escapeRegex(first)}[\\s\\S]*?^${escapeRegex(last)}.*\\n`, "mu"),
	to: "",
});

/** One target of the app's `project.json`, edited as text so the file keeps its layout. */
const dropTarget = (name) => ({
	file: `${APP}/project.json`,
	from: new RegExp(`^ {4}"${name}": \\{\\n(?: {6}.*\\n)*? {4}\\},\\n`, "mu"),
	to: "",
});

/** The two rows and bullets the stack's pages use to offer both methods; each project states its own. */
const README_ROW = /^\| Identity \| One IAM service .*\n/mu;
const OVERVIEW_CHOICE = /^- Sign-in\. .*\n(?: {2}.*\n)*/mu;

/** Without Firebase there are no real values to hide. A project that signs in with it keeps these lines. */
const FIREBASE_IGNORES = { file: `${APP}/.gitignore`, from: /\n# A real Firebase project's values stay .*\n(?:\/.*\n)+/u, to: "" };

const GOOGLE_KEYCHAIN_GROUP = /^.*com\.google\.GIDSignIn.*\n/mu;

/** `serve iam-service --configuration=firebase` is for the stack, which holds both methods. */
const FIREBASE_SERVE = [
	{ file: `${IAM}/package.json`, from: /^ *"firebase-sign-in": .*\n/mu, to: "" },
	{ file: `${IAM}/package.json`, from: /^ {10}"firebase": \{\n(?: {12}.*\n)+ {10}\},\n/gmu, to: "" },
];
const APPLE_CAPABILITY = /^\s*<key>com\.apple\.developer\.applesignin<\/key>\n\s*<array>\n.*\n\s*<\/array>\n/mu;
const GOOGLE_URL_TYPE = /^\s*<key>CFBundleURLTypes<\/key>\n[\s\S]*?<\/dict>\n\s*<\/array>\n/mu;
const GOOGLE_SCHEME = /\n\/\/ The URL scheme Google sign-in returns to\.[\s\S]*Firebase\.xcconfig"\n/u;
const XCCONFIGS = ["ios/Flutter/Debug", "ios/Flutter/Release", "macos/Flutter/Flutter-Debug", "macos/Flutter/Flutter-Release"];

const FIREBASE_DEPLOY = `# Firebase sign-in. Credentials come from the runtime service account.
SERVICE_ENV_VARS+=(
	# Only for revoking Sign in with Apple when an account is deleted.
	"IAM_SERVICE_FIREBASE_API_KEY=\${IAM_SERVICE_FIREBASE_API_KEY:-}"
	"IAM_SERVICE_FIREBASE_PROJECT_ID=\${IAM_SERVICE_FIREBASE_PROJECT_ID:?Set IAM_SERVICE_FIREBASE_PROJECT_ID to your Firebase project}"
)
`;

/** The emulator specs go, and with them what looks for their emulator. */
const EMULATOR_SETUP = { file: `${IAM}/vitest.config.mts`, from: /^\t\tglobalSetup: .*\n/mu, to: "" };
/** Its cache input asks for the Auth emulator, which only Firebase's specs use. */
const EMULATOR_INPUT = { file: `${IAM}/package.json`, from: /,\n {6}"test": \{\n(?: {8}.*\n)+ {6}\}/u, to: "" };

const BETTER_AUTH_SPECS = [
	"auth-mail-job",
	"auth-mailer",
	"auth-mails",
	"auth-options",
	"better-auth-accounts",
	"better-auth-compatibility",
	"better-auth-app",
	"better-auth-config",
	"browser-handoff",
	"mails",
	"social-sign-in",
	"start-sign-in",
].map((name) => `${IAM}/__tests__/${name}.spec.ts`);
/** What only those specs use. */
const SOCIAL_SPEC_SUPPORT = ["social-app", "stand-in-provider"].map((name) => `${IAM}/__tests__/support/${name}.ts`);

const FIREBASE_SPECS = [
	...["accounts", "app", "compatibility", "config", "method", "sign-in", "token-gate"].map(
		(name) => `${IAM}/__tests__/firebase-${name}.spec.ts`
	),
	`${IAM}/__tests__/support/firebase-emulator.ts`,
];

/** A project with Better Auth sign-in drops everything Firebase. */
const betterAuth = {
	candidates: ["@firebase/util", "better-auth-firebase-auth", "firebase-admin", "jose"],
	edits: [
		...dropKeys(`${IAM}/package.json`, ["better-auth-firebase-auth", "firebase-admin", "jose"]),
		...dropKeys(`${IAM}/pnpm-workspace.yaml`, ["@firebase/util"]),
		{ file: "tsconfig.json", from: /\s*\{\s*"path":\s*"\.\/platforms\/gcp\/auth-firebase"\s*\},?/u, to: "" },
		{ file: "package.json", from: /^ *"infra:firebase":.*\n/mu, to: "" },
		dropBlock(".env.example", "# Firebase sign-in (optional)", "# FIREBASE_AUTH_EMULATOR_HOST="),
		...dropKeys(`${APP}/pubspec.yaml`, [
			"firebase_auth",
			"firebase_auth_platform_interface",
			"firebase_core",
			"google_sign_in",
			"google_sign_in_platform_interface",
		]),
		{ file: `${APP}/ios/Runner.xcodeproj/project.pbxproj`, from: /^\s*CODE_SIGN_ENTITLEMENTS = .*\n/gmu, to: "" },
		dropTarget("build-web"),
		dropTarget("run-web"),
		dropTarget("e2e-web"),
		dropTarget("firebase-setup"),
		FIREBASE_IGNORES,
		EMULATOR_INPUT,
		EMULATOR_SETUP,
		...FIREBASE_SERVE,
		...["DebugProfile", "Release"].map((name) => ({
			file: `${APP}/macos/Runner/${name}.entitlements`,
			from: APPLE_CAPABILITY,
			to: "",
		})),
		...["ios", "macos"].map((platform) => ({ file: `${APP}/${platform}/Runner/Info.plist`, from: GOOGLE_URL_TYPE, to: "" })),
		...XCCONFIGS.map((name) => ({ file: `${APP}/${name}.xcconfig`, from: GOOGLE_SCHEME, to: "" })),
		// Google sign-in's keychain group.
		...["DebugProfile", "Release"].map((name) => ({
			file: `${APP}/macos/Runner/${name}.entitlements`,
			from: GOOGLE_KEYCHAIN_GROUP,
			to: "",
		})),
		{ file: `${APP}/brand.targets.json`, from: /,\n\s*"web": true/u, to: "" },
		{ file: `${APP}/flutter_launcher_icons.yaml`, from: /\n {2}web:\n(?: {4}.*\n)+/u, to: "" },
		{ file: `${APP}/README.md`, from: "## Firebase sign-in", to: dropSection("## Firebase sign-in") },
		{ file: `${APP}/README.md`, from: "## Running in a browser", to: dropSection("## Running in a browser") },
		{ file: `${APP}/CLAUDE.md`, from: /^- The app also runs in a browser.*\n/mu, to: "- Keep `lib/` free of `dart:io`.\n" },
		{ file: `${IAM}/README.md`, from: "## Firebase sign-in", to: dropSection("## Firebase sign-in") },
		{
			file: ".claude/skills/library-adapter-tests/SKILL.md",
			from: /^- Vendor providers are tested in their platform package.*\n {2}`platforms\/gcp\/\.claude.*\n/mu,
			to: "",
		},
	],
	paths: [
		`${IAM}/src/lib/sign-in/firebase`,
		...FIREBASE_SPECS,
		"platforms/gcp/auth-firebase",
		"platforms/gcp/.claude",
		`${APP}/lib/core/auth/sign_in/firebase.dart`,
		`${APP}/lib/core/auth/sign_in/firebase_access.dart`,
		`${APP}/lib/firebase_options.dart`,
		`${APP}/test/firebase_access_test.dart`,
		`${APP}/test/firebase_sign_in_test.dart`,
		`${APP}/integration_test/firebase_sign_up_test.dart`,
		`${APP}/integration_test/web_test.dart`,
		`${APP}/test_driver/web_test.dart`,
		`${APP}/web`,
		`${APP}/ios/Runner/Runner.entitlements`,
		"scripts/flutter/e2e-web.mjs",
		"scripts/flutter/firebase-config.test.mjs",
		"scripts/flutter/firebase-setup.mjs",
		"scripts/flutter/lib/firebase.mjs",
		"scripts/flutter/lib/firebase.test.mjs",
	],
};

/** The stack's documents describe the Better Auth sign-in it runs with; the app product's say only what it has. */
const FIREBASE_DOCS = [
	[`${APP}/README.md`, "; the web twin is `/design` in `apps/todo-ui`.", "."],
	[
		`${APP}/README.md`,
		"The app signs in with email and password against iam-service, then",
		"The app signs in with Firebase (email and password, Google or Apple), then",
	],
	[`${APP}/README.md`, ' Two-factor accounts get a "not supported on mobile yet" message.', ""],
	[
		`${APP}/README.md`,
		/give `WEB_APP_URL` \(a `--dart-define` or a line in `env\/\.env`\) the same value as\niam-service's `IAM_SERVICE_WEB_APP_URL`\./u,
		"give `WEB_APP_URL` (a `--dart-define` or a line in `env/.env`) the address\nthe web app is served from.",
	],
	[
		`${APP}/README.md`,
		"A Firebase build first stores it as the Firebase display\nname",
		"The app first stores it as the Firebase display\nname",
	],
	[
		`${APP}/README.md`,
		/with the password \(Better Auth\), or with the\n {2}password, Google or Apple \(Firebase\)\./u,
		"with the password, Google or Apple.",
	],
	[`${APP}/README.md`, "(the Better Auth default)", "(`IAM_SERVICE_ACCOUNT_RESTORE_DAYS`)"],
	[
		`${APP}/README.md`,
		"The other sign-in method is Firebase: email and password, Google and Apple (not in the Android app). Firebase",
		"The app signs in with Firebase: email and password, Google and Apple (not in the Android app). Firebase",
	],
	[`${APP}/README.md`, /^One line picks the method[\s\S]*?(?=^### Setup$)/mu, ""],
	[
		`${APP}/README.md`,
		/^The stack's committed sign-in method[\s\S]*?(?=^An Android phone on a cable)/mu,
		`To use a real project on your computer, put its id in \`IAM_SERVICE_FIREBASE_PROJECT_ID\` in \`.env\` and remove the
\`FIREBASE_AUTH_EMULATOR_HOST\` line. The service checks tokens with your Google login, so run
\`gcloud auth application-default login\` once:

\`\`\`bash
pnpm nx serve iam-service
pnpm nx serve todo-service
flutter run -t lib/main.local.dart     # in apps/todo-mobile; add the URLs for your device, as above
\`\`\`

`,
	],
	[
		`${APP}/README.md`,
		"Start the Auth emulator and the services with Firebase active (see",
		"Start the Auth emulator and the services (see",
	],
	[
		`${APP}/README.md`,
		"A Firebase project's web app is this same app. A Better Auth project uses `apps/todo-ui` instead.",
		"The web app is this same app.",
	],
	[`${APP}/README.md`, /It needs Firebase active in the app and\nin iam-service, both services/u, "It needs both services"],
	[
		`${IAM}/README.md`,
		"`./better-auth`, or `./firebase` in a project created with\n`init-project --identity=firebase`.",
		"`./firebase`.",
	],
	// The settings only Better Auth's own sign-in reads.
	[`${IAM}/README.md`, /^\| `IAM_SERVICE_(?:APPLE|APP_RETURN|DISCORD|EMAIL|GITHUB|GOOGLE|PASSKEY|SMTP|WEB_APP)_.*\n/gmu, ""],
	[
		"README.md",
		"pnpm nx serve todo-service   # the example API: http://localhost:33002/docs\n",
		"pnpm nx serve todo-service   # the example API: http://localhost:33002/docs\npnpm infra:firebase          # the Firebase Auth emulator\npnpm nx run todo-mobile:run-web -- --dart-define=AUTH_EMULATOR=true   # the web app\n",
	],
	[
		"README.md",
		/^pnpm nx test <project> .*\n/mu,
		"pnpm nx test <project>                                        # run a project's Vitest suite\n# iam-service's sign-in tests need `pnpm infra:firebase` running. Without it they are skipped with a warning; CI starts its own.\n",
	],
	[
		"README.md",
		"Identity: Better Auth (cookie sessions, admin + bearer) mounted",
		"Identity: Firebase sign-in; Better Auth sessions (admin + bearer) mounted",
	],
	["AGENTS.md", "- A project has one sign-in method, Better Auth or Firebase,", "- The project signs in with Firebase,"],
	[
		"AGENTS.md",
		"Method-specific code stays in that folder's `better-auth/` or `firebase/`.",
		"Code for Firebase sign-in stays in that folder's `firebase/`.",
	],
	[
		"SECURITY.md",
		/httpOnly prefixed cookies, revocable database sessions,\n {2}optional two-factor and passkeys\./u,
		"Firebase sign-in, revocable database sessions.",
	],
	["SECURITY.md", /^- \*\*The todo-ui pages\*\*.*\n(?: {2}.*\n)*/mu, ""],
].map(([file, from, to]) => ({ file, from, to }));

/** The generated CI has no `.env`, so without this the emulator specs would be skipped and the job still pass. */
const withAuthEmulator = (command) =>
	`pnpm dlx firebase-tools@16.0.1 emulators:exec --only auth --project demo-gentlemans-stack \\\n            --config LOCAL_INFRA/firebase.json ${command}`;
const EMULATOR_CI = [
	{
		file: ".github/workflows/_verify.yml",
		from: "      - run: pnpm nx affected -t test --exclude='tag:platform:flutter'\n",
		to: `      # The sign-in specs run against the Firebase Auth emulator. It runs on Node and needs no Google account.\n      - run: |\n          ${withAuthEmulator(`"pnpm nx affected -t test --exclude='tag:platform:flutter'"`)}\n`,
	},
	{
		file: ".github/workflows/_verify.yml",
		// biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub Actions syntax, matched as text
		from: '        run: pnpm check:mutations --base "origin/${{ github.event.repository.default_branch }}"\n',
		// biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub Actions syntax, written as text
		to: `        run: |\n          ${withAuthEmulator("'pnpm check:mutations --base \"origin/${{ github.event.repository.default_branch }}\"'")}\n`,
	},
];

/** The app product, with Firebase sign-in, drops Better Auth's own sign-in and the React app that uses it. */
const firebase = {
	candidates: ["@better-auth/passkey", "qrcode.react"],
	edits: [
		...FIREBASE_SERVE,
		...FIREBASE_DOCS,
		...EMULATOR_CI,
		{
			file: `${IAM}/README.md`,
			from: "CI does not set it, so CI does not run them yet. Run them with\n",
			to: "`.env` sets it here, so start the emulator to run them. CI starts its own\nemulator (`.github/workflows/_verify.yml`). Run them with\n",
		},
		{ file: `${IAM}/src/lib/sign-in/index.ts`, from: '"./better-auth"', to: '"./firebase"' },
		{ file: `${APP}/lib/core/auth/sign_in/active.dart`, from: "export 'better_auth.dart';", to: "export 'firebase.dart';" },
		// It offers the method this project does not have.
		{
			file: `${APP}/lib/core/auth/sign_in/active.dart`,
			from: /^\/\/ The sign-in method[\s\S]*?(?=^export)/mu,
			to: "// The sign-in method this app is built with.\n",
		},
		...dropKeys(`${IAM}/package.json`, [
			"@better-auth/passkey",
			"@gentlemans-stack/email",
			"@gentlemans-stack/email-templates",
			"@gentlemans-stack/queue-connector",
			"@gentlemans-stack/smtp-email-connector",
			"@react-email/render",
			"bullmq",
			"ioredis",
			"nodemailer",
			"react",
			"react-email",
		]),
		{ file: "tsconfig.json", from: /\s*\{\s*"path":\s*"\.\/apps\/todo-ui"\s*\},?/u, to: "" },
		{ file: "biome.jsonc", from: /,\n\s*"overrides": \[[\s\S]*apps\/todo-ui\/e2e[\s\S]*\n {2}\]/u, to: "" },
		// Both name todo-ui; the Flutter app's browser test takes the place of its e2e.
		{
			file: ".github/workflows/ci.yml",
			// biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub Actions syntax, matched as text
			from: "      E2E_PASSWORD: ${{ secrets.E2E_PASSWORD }}\n    uses: ./.github/workflows/_verify.yml\n",
			// biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub Actions syntax, written as text
			to: '      E2E_PASSWORD: ${{ secrets.E2E_PASSWORD }}\n    uses: ./.github/workflows/_verify.yml\n    with:\n      e2e-project: ""\n      e2e-web-project: todo-mobile\n',
		},
		{ file: ".github/workflows/ci.yml", from: /\n {2}budgets:\n(?: {4}.*\n)+/u, to: "" },
		dropBlock(".env.example", "# Passkey relying-party ID", "# IAM_SERVICE_DISCORD_CLIENT_SECRET="),
		dropBlock(".env.example", "# Password reset and verification mails", "IAM_SERVICE_EMAIL_FROM="),
		{
			file: ".env.example",
			from: "# Firebase sign-in (optional). Better Auth is the active method; these are read only when Firebase is active.",
			to: "# Firebase sign-in. These values work with the local emulator: put your project id here before you deploy.",
		},
		{
			file: ".env.example",
			from: /^# IAM_SERVICE_FIREBASE_PROJECT_ID=.*$/mu,
			to: "IAM_SERVICE_FIREBASE_PROJECT_ID=demo-gentlemans-stack",
		},
		{ file: ".env.example", from: /^# FIREBASE_AUTH_EMULATOR_HOST=/mu, to: "FIREBASE_AUTH_EMULATOR_HOST=" },
		dropBlock(".env.example", "# todo-ui e2e", "E2E_PASSWORD="),
		{ file: ".env.example", from: "set when building todo-ui", to: "set when building a web app" },
		{ file: `${IAM}/README.md`, from: "## Better Auth", to: dropSection("## Better Auth") },
		// No shared cookie, passkeys or mails; the Firebase project takes their place. The React app's settings go with it.
		{ file: `${IAM}/cloud-run.config.sh`, from: /^# Better Auth's own sign-in[\s\S]*/mu, to: FIREBASE_DEPLOY },
		{
			file: ".github/workflows/deploy-cloud-run.yml",
			from: /^ +(?:IAM_SERVICE_(?:APPLE|APP|COOKIE|DISCORD|EMAIL|GITHUB|GOOGLE|PASSKEY|SMTP|WEB)_[A-Z_]+|WEB_APP_[A-Z_]+|VITE_[A-Z_]+): .*\n/gmu,
			to: "",
		},
		{
			file: ".github/workflows/deploy-cloud-run.yml",
			from: /^(?<indent> +)(?=IAM_SERVICE_TRUSTED_ORIGINS:)/mu,
			// biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub Actions syntax, written as text
			to: "$<indent>IAM_SERVICE_FIREBASE_API_KEY: ${{ vars.IAM_SERVICE_FIREBASE_API_KEY }}\n$<indent>IAM_SERVICE_FIREBASE_PROJECT_ID: ${{ vars.IAM_SERVICE_FIREBASE_PROJECT_ID }}\n$<indent>",
		},
		{
			file: "README.md",
			from: README_ROW,
			to: "| Identity | One IAM service: Firebase sign-in with email, Google and Apple; sessions, roles and bans in Better Auth |\n",
		},
		{ file: "docs/overview.md", from: OVERVIEW_CHOICE, to: "" },
		// The system map draws todo-ui.
		{ file: "docs/overview.md", from: /^!\[todo-ui .*\(diagrams\/system-map\.svg\)\n\n/mu, to: "" },
		{
			file: "docs/overview.md",
			from: /^- Two apps\..*\n(?: {2}.*\n)*/mu,
			to: "- Two apps. `apps/todo-mobile` is a Flutter app for iOS, Android and the web, themed from the design tokens, that signs in\n  with Firebase and works offline. `apps/todo-site` is its website.\n",
		},
		{
			file: "docs/overview.md",
			from: "`services/todo-service` and `apps/todo-ui`",
			to: "`services/todo-service` and `apps/todo-mobile`",
		},
		{
			file: "docs/stack-backend.md",
			from: /two-factor \(TOTP\), passkeys, sign-in and account linking[\s\S]*?for the account page\./u,
			to: "and Firebase sign-in (below) in place of its own.",
		},
		{ file: "docs/stack-backend.md", from: "(with `@better-auth/passkey`) ", to: "" },
		{ file: "docs/identity.md", from: "### Better Auth sign-in", to: dropSection("### Better Auth sign-in") },
		{ file: "docs/identity.md", from: "### Which to choose", to: dropSection("### Which to choose") },
		{ file: "README.md", from: " → `apps/todo-ui`", to: "" },
		{ file: "README.md", from: /^(?:pnpm nx (?:dev todo-ui|run todo-ui:)|node \S+ todo-ui |apps\/todo-ui ).*\n/gmu, to: "" },
		{ file: "README.md", from: /\s*`E2E_PASSWORD`\n[\s\S]*?#tests\)\./u, to: "" },
		{ file: "README.md", from: "A click in todo-ui", to: "A click in a web app" },
		{ file: "README.md", from: "for todo-ui,", to: "for a web app," },
		{ file: "README.md", from: "; todo-ui signs in against it", to: "" },
		{ file: "docs/backlog.md", from: /\[apps\/todo-ui\]\(\.\.\/apps\/todo-ui\/README\.md\)/gu, to: "the stack's `todo-ui`" },
	],
	paths: [
		`${IAM}/src/lib/sign-in/better-auth`,
		...BETTER_AUTH_SPECS,
		...SOCIAL_SPEC_SUPPORT,
		`${APP}/lib/core/auth/sign_in/better_auth.dart`,
		`${APP}/test/better_auth_test.dart`,
		"apps/todo-ui",
		"docs/diagrams/account-mail-queue.svg",
	],
};

const PLANS = { "better-auth": betterAuth, firebase };

export const identityPlan = (identity) => PLANS[identity];

export const applyIdentity = applyPlan;
