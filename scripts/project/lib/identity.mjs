/**
 * What `init-project --identity` removes. The stack holds both sign-in methods; a project keeps one. For each identity:
 * the paths to delete, the edits (the one-line index files among them) and the dependencies that may now be unused.
 *
 * A listed path or text that is missing fails the run, so the list cannot go stale.
 *
 * Used by: `init-project.mjs`.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const IDENTITIES = ["better-auth", "firebase"];
export const DEFAULT_IDENTITY = "better-auth";

const IAM = "services/iam-service";
const APP = "apps/todo-mobile";
const HEADING_LINE = /^(?<hashes>#{1,6}) /u;
const REGEX_CHARS = /[.*+?^${}()|[\]\\]/gu;

const escapeRegex = (text) => text.replace(REGEX_CHARS, "\\$&");

/** Removes the heading that starts with `heading` and everything under it. */
export const dropSection = (heading) => (text) => {
	const lines = text.split("\n");
	const start = lines.findIndex((line) => line.startsWith(heading));
	if (start === -1) {
		return text;
	}
	const level = HEADING_LINE.exec(lines[start])?.[1].length ?? 1;
	let end = start + 1;
	let fenced = false;
	for (; end < lines.length; end += 1) {
		// A `#` inside a code block is a shell comment, not a heading.
		fenced = lines[end].startsWith("```") ? !fenced : fenced;
		const depth = fenced ? undefined : HEADING_LINE.exec(lines[end])?.[1].length;
		if (depth !== undefined && depth <= level) {
			break;
		}
	}
	return [...lines.slice(0, start), ...lines.slice(end)].join("\n");
};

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
const OVERVIEW_CHOICE = /^- Sign-in\. A new project picks.*\n(?: {2}.*\n)*/mu;

const BETTER_AUTH_SPECS = [
	"auth-mail-job",
	"auth-mailer",
	"auth-mails",
	"auth-options",
	"better-auth-compatibility",
	"better-auth-app",
	"better-auth-config",
	"mails",
	"start-sign-in",
].map((name) => `${IAM}/__tests__/${name}.spec.ts`);

const FIREBASE_SPECS = ["app", "compatibility", "config", "method", "sign-in", "token-gate"].map(
	(name) => `${IAM}/__tests__/firebase-${name}.spec.ts`
);

/** A project with Better Auth sign-in drops everything Firebase. */
const betterAuth = {
	candidates: ["@firebase/util", "better-auth-firebase-auth", "firebase-admin", "jose"],
	edits: [
		...dropKeys(`${IAM}/package.json`, ["better-auth-firebase-auth", "firebase-admin", "jose"]),
		...dropKeys(`${IAM}/pnpm-workspace.yaml`, ["@firebase/util"]),
		{ file: "tsconfig.json", from: /\s*\{\s*"path":\s*"\.\/platforms\/gcp\/auth-firebase"\s*\},?/u, to: "" },
		{ file: "package.json", from: /^ *"infra:firebase":.*\n/mu, to: "" },
		dropBlock(".env.example", "# Firebase sign-in (optional)", "# FIREBASE_AUTH_EMULATOR_HOST="),
		...dropKeys(`${APP}/pubspec.yaml`, ["firebase_auth", "firebase_core", "google_sign_in", "google_sign_in_platform_interface"]),
		{ file: `${APP}/ios/Runner.xcodeproj/project.pbxproj`, from: /^\s*CODE_SIGN_ENTITLEMENTS = .*\n/gmu, to: "" },
		dropTarget("build-web"),
		dropTarget("run-web"),
		dropTarget("e2e-web"),
		{ file: `${APP}/brand.targets.json`, from: /,\n\s*"web": true/u, to: "" },
		{ file: `${APP}/flutter_launcher_icons.yaml`, from: /\n {2}web:\n(?: {4}.*\n)+/u, to: "" },
		{ file: `${APP}/README.md`, from: "## Firebase sign-in", to: dropSection("## Firebase sign-in") },
		{ file: `${APP}/README.md`, from: "## Running in a browser", to: dropSection("## Running in a browser") },
		{ file: `${APP}/CLAUDE.md`, from: /^- The app also runs in a browser.*\n/mu, to: "- Keep `lib/` free of `dart:io`.\n" },
		{ file: `${IAM}/README.md`, from: "## Firebase sign-in", to: dropSection("## Firebase sign-in") },
		{
			file: "README.md",
			from: README_ROW,
			to: "| Identity | One IAM service on Better Auth: cookie and bearer sessions, two-factor, passkeys, GitHub and Discord linking, account deletion |\n",
		},
		{ file: "README.md", from: /^platforms\/gcp\/auth-firebase .*\n/mu, to: "" },
		{ file: "README.md", from: "+ auth-firebase dep, ", to: "+ " },
		{ file: "docs/overview.md", from: OVERVIEW_CHOICE, to: "" },
		{ file: "docs/identity.md", from: "### Firebase sign-in", to: dropSection("### Firebase sign-in") },
		{ file: "docs/identity.md", from: "### Which to choose", to: dropSection("### Which to choose") },
		{ file: "docs/stack-backend.md", from: "### Firebase sign-in", to: dropSection("### Firebase sign-in") },
		{ file: "docs/stack.md", from: /^\| Identity \| \[Firebase sign-in\].*\n/mu, to: "" },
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
	],
};

/** A project with Firebase sign-in drops Better Auth's own sign-in and the React app that uses it. */
const firebase = {
	candidates: ["@better-auth/passkey", "qrcode.react"],
	edits: [
		{ file: `${IAM}/src/lib/sign-in/index.ts`, from: '"./better-auth"', to: '"./firebase"' },
		{ file: `${APP}/lib/core/auth/sign_in/active.dart`, from: "export 'better_auth.dart';", to: "export 'firebase.dart';" },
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
		{ file: `${APP}/swagger_parser.yaml`, from: /^\s*- \/auth\/sign-(?:in|up)\/email\n/gmu, to: "" },
		{ file: `${APP}/swagger_parser.yaml`, from: "email sign-up/in, sign-out", to: "sign-out" },
		// The store tool writes the website's images into the React app; there is none, so they go to the build folder.
		{ file: `${APP}/brand-assets.config.json`, from: '"../todo-ui/public"', to: '"build/website"' },
		{ file: `${IAM}/README.md`, from: "## Better Auth", to: dropSection("## Better Auth") },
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
			to: "- One app. `apps/todo-mobile` is a Flutter app for iOS, Android and the web, themed from the design tokens. It signs in\n  with Firebase and lists workspaces and todos, read-only.\n",
		},
		{
			file: "docs/overview.md",
			from: "`services/todo-service` and `apps/todo-ui`",
			to: "`services/todo-service` and `apps/todo-mobile`",
		},
		{
			file: "docs/stack-backend.md",
			from: /two-factor \(TOTP\), passkeys, account linking[\s\S]*?for the account page\./u,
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
		`${APP}/lib/core/auth/sign_in/better_auth.dart`,
		`${APP}/test/better_auth_test.dart`,
		"apps/todo-ui",
		"docs/diagrams/account-mail-queue.svg",
	],
};

const PLANS = { "better-auth": betterAuth, firebase };

export const identityPlan = (identity) => PLANS[identity];

/** `to` is a replacement, or a function of the whole file when `from` only proves the text is there. */
const applyEdit = (text, { from, to }) => {
	if (typeof to === "function") {
		return text.includes(from) ? to(text) : text;
	}
	return text.replace(from, to);
};

/**
 * Deletes and edits what `plan` lists under `root`. Everything is checked before anything is written, so a stale entry
 * leaves the tree as it was. With `write: false` it only checks.
 */
export const applyIdentity = ({ plan, root, write = true }) => {
	const missing = plan.paths.filter((path) => !existsSync(join(root, path))).map((path) => `no ${path}`);
	const contents = new Map();
	for (const edit of plan.edits) {
		if (!existsSync(join(root, edit.file))) {
			missing.push(`no ${edit.file}`);
			continue;
		}
		const before = contents.get(edit.file) ?? readFileSync(join(root, edit.file), "utf8");
		const after = applyEdit(before, edit);
		if (after === before) {
			missing.push(`${edit.file} has no ${edit.from}`);
		}
		contents.set(edit.file, after);
	}
	if (missing.length > 0) {
		throw new Error(`The identity list is stale (scripts/project/lib/identity.mjs):\n  ${missing.join("\n  ")}`);
	}
	if (write) {
		for (const [file, content] of contents) {
			writeFileSync(join(root, file), content);
		}
		for (const path of plan.paths) {
			rmSync(join(root, path), { force: true, recursive: true });
		}
	}
	return { deleted: plan.paths, edited: [...contents.keys()] };
};
