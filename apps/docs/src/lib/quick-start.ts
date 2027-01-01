/**
 * The landing page's quick start: turn a project name into the commands that download and run the stack. Pure functions, so the
 * rules mirror `scripts/project/init-project.mjs` (its KEBAB, ORG_ID and REPO patterns and its defaults) and are easy to test.
 */

export type Line = { comment?: boolean; text: string };

export type Product = "app" | "web";

export type Fields = {
	/** App product only: people can use the app without signing in. */
	allowGuests: boolean;
	/** Blank means "use the default derived from the name". */
	displayName: string;
	/** Blank means "use the default derived from the name". */
	orgId: string;
	product: Product;
	/** Blank means "none": the stack's URLs are kept. */
	repo: string;
	slug: string;
};

export type Errors = { orgId?: string; repo?: string; slug?: string };

export type Block = { lines: readonly Line[]; title: string };

export type QuickStart = { blocks: readonly Block[]; displayName: string; orgId: string; slug: string };

/** The release the command downloads, set from the root `package.json` at build time: `main` can be ahead of npm. */
declare const __STACK_VERSION__: string;
export const RELEASE_TAG = `v${__STACK_VERSION__}`;

/** The public skill's text at the same release, so the prompt works when the skill is not installed. */
export const SKILL_URL = `https://raw.githubusercontent.com/ersanyamarya/gentlemans-stack/${RELEASE_TAG}/skills/gentlemans-stack/SKILL.md`;

/** The second way to start: a prompt to paste into a coding agent. */
export const AGENT_PROMPT: readonly Line[] = [
	{ text: "Set up a new project on Gentleman's Stack. Read its skill, follow it, and install nothing without asking me:" },
	{ text: SKILL_URL },
	{ text: "What I want to build: (a web app or a mobile app? Describe it here, or ask me)" },
];

export const DEFAULT_SLUG = "my-app";
export const EMPTY_FIELDS: Fields = {
	allowGuests: false,
	displayName: "",
	orgId: "",
	product: "web",
	repo: "",
	slug: DEFAULT_SLUG,
};

export const MAX_SLUG = 50;
const MAX_DISPLAY_NAME = 60;

// The same patterns as scripts/project/init-project.mjs.
const KEBAB = /^[a-z][a-z0-9-]*$/u;
const ORG_ID = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/u;
const SHELL_SPECIAL = /[$`\\"!']/u;
const REPO = /^[\w.-]+\/[\w.-]+$/u;

/** Lowercase, and runs of whitespace become one dash. Nothing else is changed, so a bad character stays visible as an error. */
export const normalizeSlug = (raw: string) => raw.trim().toLowerCase().replaceAll(/\s+/gu, "-");

/** "my-app" becomes "My App", as the init script derives it. */
export const defaultDisplayName = (slug: string) =>
	slug
		.split("-")
		.filter(Boolean)
		.map((word) => word[0]?.toUpperCase() + word.slice(1))
		.join(" ");

export const defaultOrgId = (slug: string) => `com.${slug.replaceAll("-", "")}`;

/**
 * Quote one shell argument. Plain text goes in double quotes; if it holds a character the shell would still treat as special
 * inside them (`$`, a backtick, `\`, `"` or `!` for history expansion), it goes in single quotes with each `'` closed and
 * reopened, which no shell expands.
 */
export const shellQuote = (value: string) => {
	if (SHELL_SPECIAL.test(value)) {
		return `'${value.replaceAll("'", `'\\''`)}'`;
	}
	return `"${value}"`;
};

/** Control characters (newlines, tabs) cannot be pasted safely into a command, so they become spaces. */
const cleanDisplayName = (raw: string) => raw.replaceAll(/\p{Cc}+/gu, " ").trim();

export const validate = (fields: Fields): Errors => {
	const errors: Errors = {};
	const slug = normalizeSlug(fields.slug);
	if (slug === "") {
		errors.slug = "Enter a project name.";
	} else if (slug.length > MAX_SLUG) {
		errors.slug = `Use at most ${MAX_SLUG} characters.`;
	} else if (!KEBAB.test(slug)) {
		errors.slug = "Start with a letter, then use only lowercase letters, digits and dashes.";
	}
	const orgId = fields.orgId.trim();
	if (orgId !== "" && !ORG_ID.test(orgId)) {
		errors.orgId = "Use a reverse-domain id such as com.acme: lowercase letters and digits between dots.";
	}
	const repo = fields.repo.trim();
	if (repo !== "" && !REPO.test(repo)) {
		errors.repo = "Use owner/name, for example acme/my-app.";
	}
	return errors;
};

export const hasErrors = (errors: Errors) => Boolean(errors.slug ?? errors.orgId ?? errors.repo);

/** What to run in the new folder. The app product also needs the Auth emulator, the Flutter app and the website. */
const runBlocks = (slug: string, product: Product): readonly Block[] => {
	const firstRun: Block = {
		lines: [
			{ text: `cd ${slug}` },
			{ text: "cp .env.example .env" },
			{ comment: true, text: "# set IAM_SERVICE_AUTH_SECRET in .env to a random string of at least 32 characters" },
			{ text: "pnpm infra:up" },
		],
		title: "2 · first run",
	};
	const app = product === "app";
	const servers = [
		...(app ? [{ text: "pnpm infra:firebase", title: "Firebase Auth emulator" }] : []),
		{ text: "pnpm nx serve iam-service", title: "serve" },
		{ text: "pnpm nx serve todo-service", title: "serve" },
		...(app
			? [
					{ text: `pnpm nx run ${slug}-mobile:run-web -- --dart-define=AUTH_EMULATOR=true`, title: "the app in Chrome" },
					{ text: `pnpm nx dev ${slug}-site`, title: "the website" },
				]
			: [{ text: `pnpm nx dev ${slug}-web-app`, title: "serve" }]),
	];
	return [
		firstRun,
		...servers.map(({ text, title }, index) => ({ lines: [{ text }], title: `3 · ${title}, terminal ${index + 1}` })),
	];
};

/** The command blocks for valid fields, or `undefined` when any field is invalid. */
export const buildQuickStart = (fields: Fields): QuickStart | undefined => {
	if (hasErrors(validate(fields))) {
		return;
	}
	const slug = normalizeSlug(fields.slug);
	const displayName = (cleanDisplayName(fields.displayName).slice(0, MAX_DISPLAY_NAME) || defaultDisplayName(slug)).trim();
	const orgId = fields.orgId.trim() || defaultOrgId(slug);
	const repo = fields.repo.trim();

	const { product } = fields;

	const init = [
		`node ${slug}/scripts/project/init-project.mjs --yes --product ${product} --slug ${slug} --name ${shellQuote(displayName)} --org-id ${orgId}`,
		product === "app" && fields.allowGuests ? "--allow-guests" : "",
		repo ? `--repo ${repo}` : "",
	]
		.filter(Boolean)
		.join(" ");

	return {
		blocks: [
			{
				lines: [{ text: `npx tiged "ersanyamarya/gentlemans-stack#${RELEASE_TAG}" ${slug} && ${init}` }],
				title: "1 · download and set up",
			},
			...runBlocks(slug, product),
		],
		displayName,
		orgId,
		slug,
	};
};

/** A `?name=` value from the address bar: returned only when it is a valid project name. */
export const slugFromQuery = (value: string | null) => {
	if (value === null) {
		return;
	}
	const slug = normalizeSlug(value);
	return hasErrors(validate({ ...EMPTY_FIELDS, slug })) ? undefined : slug;
};
