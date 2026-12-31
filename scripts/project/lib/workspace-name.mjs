/**
 * What `--workspace-name team|space` changes: every "workspace" of the product in the copied code, file names, routes,
 * collections and UI text. The monorepo's own "workspace" (pnpm, Nx, VS Code) stays, and so do the names the published
 * packages own. A new project has no data, so nothing is migrated.
 *
 * Every word is renamed unless KEPT matches it, so new product code needs no entry here. New monorepo wording does: the
 * run fails when the result reads like a renamed pnpm or Nx term, and on a German string with no grammar rule.
 *
 * Used by: init-project.mjs and check-identity.mjs.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

export const WORKSPACE_NAMES = ["workspace", "team", "space"];

/** Text that keeps the word. Matched without case. */
export const KEPT = [
	// The monorepo's own meaning.
	"workspace:(?=[*^~\\d])",
	"--workspace(?![-\\w])",
	"pnpm[- ]workspaces?(?:\\.yaml)?",
	"workspaceRoot",
	"workspaceFolder",
	"GITHUB_WORKSPACE",
	"workspace_modules",
	"copy-workspace-modules",
	"workspace-data",
	"workspaceVersion",
	"workspacePackages",
	"(?:sublime|code)-workspace",
	"@nx/workspace",
	"nx[- ]workspaces?",
	'"workspaces"(?=: \\{)',
	"(?:every|any) workspace package",
	"workspace dependencies",
	"workspace:(?=\\r?$|\\s*`pnpm)",
	"exploring the workspace",
	"the workspace's package manager",
	"<workspace hash>",
	"inside the workspace so",
	// The published packages: `observability` sets the span attribute and the counter, `auth-iam` names the guard's option
	// and parameter (BOUNDARY below).
	"(?<=[\"'`])workspace\\.id(?=[\"'`])",
	"workspace\\.invites\\.accepted",
	"workspace_invites_accepted",
	"getWorkspaceId",
	// An adapted destructuring (BOUNDARY), after the rename.
	"workspaceId(?=: (?:team|space)Id\\b)",
];

/** Stands for the guard's own `workspaceId` while the text around it is renamed. */
const GUARD_KEY = "__guardKey__";

/**
 * `@gentlemans-stack/auth-iam`'s guard reads `input.workspaceId` and passes `workspaceId` on. These edits, made before the
 * rename, hand it the project's own field: the renamed input field in, and `workspaceId: <new name>Id` out.
 */
export const BOUNDARY = [
	{
		example: false,
		file: "services/iam-service/src/lib/handlers/implementers.ts",
		find: "resolveRole: ({ userId, workspaceId }) => workspaceRepository.findMemberRole({ userId, workspaceId }),",
		replace: `getWorkspaceId: ({ input }) => (input as { workspaceId?: unknown } | undefined)?.workspaceId,
		resolveRole: ({ userId, ${GUARD_KEY}: workspaceId }) => workspaceRepository.findMemberRole({ userId, workspaceId }),`,
	},
	{
		example: true,
		file: "services/todo-service/src/lib/create-app.ts",
		find: "resolveRole: ({ userId, workspaceId }) => resolveRole({ userId, workspaceId }),",
		replace: `getWorkspaceId: ({ input }) => (input as { workspaceId?: unknown } | undefined)?.workspaceId,
		resolveRole: ({ userId, ${GUARD_KEY}: workspaceId }) => resolveRole({ userId, workspaceId }),`,
	},
];

const boundaryFor = (dropExample) => BOUNDARY.filter((entry) => !(entry.example && dropExample));

/** Masculine, so `Space` takes every form of `Arbeitsbereich` as it is. */
const GERMAN_SPACE = [
	[/Arbeitsbereichen?(?![\p{L}])/gu, "Spaces"],
	[/Arbeitsbereiche?(?<genitive>s?)/gu, "Space$<genitive>"],
];

/** `Team` is neuter: the words in front of it change too. */
const GERMAN_TEAM = [
	[/Arbeitsbereichen?(?![\p{L}])/gu, "Teams"],
	[/Aktiver Arbeitsbereich/gu, "Aktives Team"],
	[/Der Arbeitsbereich/gu, "Das Team"],
	[/(?<![\p{L}])(?:der|den) Arbeitsbereich(?![\p{L}])/gu, "das Team"],
	[/einen Arbeitsbereich/gu, "ein Team"],
	[/keinen Arbeitsbereich/gu, "kein Team"],
	[/diesen Arbeitsbereich/gu, "dieses Team"],
	[/(?<article>[Ee]in|[Kk]ein|[Ee]inem|diesem) Arbeitsbereich(?![\p{L}])/gu, "$<article> Team"],
	[/des Arbeitsbereichs/gu, "des Teams"],
	// Without an article only at the start of a string.
	[/(?<=": ")Arbeitsbereich(?![\p{L}])/gu, "Team"],
];

/** A renamed monorepo term. */
const MISRENAMED = /\b(?:pnpm|nx|monorepo)[- ](?:team|space)s?\b|\b(?:team|space)(?::[*^~]|[- ](?:root|glob|protocol)\b)/iu;
/** Not the product's: history, the config's own answers, and the Nx skill with its test cases. */
const UNTOUCHED =
	/^(?:\.trail\/|gentlemans-stack\.config\.json$|\.claude\/(?:skills\/nx-workspace\/|evals\/(?:copy-repo\.sh$|triggers\/nx-workspace\/)))|(?:^|\/)pnpm-workspace\.yaml$/u;
/** The lockfile names npm packages; only the project's own folders and packages change there. */
const OWN_PACKAGE = /workspace(?=-(?:model|contracts|domain)\b)/gu;
const GERMAN_FILE = /(?:^|\/)messages\/de\.json$/u;
const MESSAGE_FILE = /(?:^|\/)messages\/[a-z]+\.json$/u;
const APP_SOURCE = /^apps\/.*\.(?:json|tsx?)$/u;
const MESSAGE_KEY = /^\s*"(?<key>[^"]+)":/gmu;
const REGEX_CHARS = /[.*+?^${}()|[\]\\]/gu;

const cased = (hit, name) => {
	if (hit === hit.toUpperCase()) {
		return name.toUpperCase();
	}
	return hit[0] === hit[0].toUpperCase() ? `${name[0].toUpperCase()}${name.slice(1)}` : name;
};

/**
 * The renamed text of one file. `keep` lists the user's own answers, which may hold the word.
 */
export const renameText = ({ file, keep = [], name, text }) => {
	if (file === "pnpm-lock.yaml") {
		return text.replace(OWN_PACKAGE, name);
	}
	let next = text;
	if (GERMAN_FILE.test(file)) {
		for (const [from, to] of name === "team" ? GERMAN_TEAM : GERMAN_SPACE) {
			next = next.replace(from, to);
		}
		if (next.includes("Arbeitsbereich")) {
			const line = next.split("\n").find((entry) => entry.includes("Arbeitsbereich"));
			throw new Error(`workspace name: ${file} has a German string with no rule in lib/workspace-name.mjs: ${line.trim()}`);
		}
	}
	const kept = [...keep.filter(Boolean).map((answer) => answer.replace(REGEX_CHARS, "\\$&")), ...KEPT];
	// `ws_` starts the workspace settings' message keys.
	const abbreviation = APP_SOURCE.test(file) ? "|\\bws_(?=[a-z])" : "";
	const pattern = new RegExp(`(?<kept>${kept.join("|")})|workspace${abbreviation}`, "gimu");
	next = next.replace(pattern, (hit, ...rest) => {
		if (rest.at(-1).kept !== undefined) {
			return hit;
		}
		return hit.toLowerCase() === "ws_" ? `${name}_` : cased(hit, name);
	});
	const wrong = next.split("\n").find((line) => MISRENAMED.test(line));
	if (wrong !== undefined) {
		throw new Error(`workspace name: ${file} would rename a monorepo term; add it to KEPT: ${wrong.trim()}`);
	}
	if (MESSAGE_FILE.test(file)) {
		const keys = [...next.matchAll(MESSAGE_KEY)].map((match) => match.groups.key);
		const twice = keys.find((key, index) => keys.indexOf(key) !== index);
		if (twice !== undefined) {
			throw new Error(`workspace name: ${file} would hold the message "${twice}" twice.`);
		}
	}
	return next;
};

/** The files whose text or path still says "workspace" in the product's sense, for the check of a generated project. */
export const workspacesLeft = ({ files, root }) =>
	files
		.filter((file) => !UNTOUCHED.test(file))
		.filter((file) => {
			const buffer = readFileSync(join(root, file));
			const text = buffer.includes(0) ? "" : buffer.toString("utf8");
			// Renaming again finds nothing to change once every word is renamed.
			return renameText({ file: "", name: "team", text: file }) !== file || renameText({ file, name: "team", text }) !== text;
		});

const boundaryEdit = ({ dropExample, file, root, text }) => {
	const edit = boundaryFor(dropExample).find((entry) => entry.file === file);
	if (!edit) {
		return text;
	}
	if (!text.includes(edit.find)) {
		throw new Error(`workspace name: ${join(root, file)} no longer holds "${edit.find}"; update lib/workspace-name.mjs.`);
	}
	return text.replace(edit.find, () => edit.replace);
};

/** The files and folders to rename, deepest first, so a folder moves after everything in it has its new name. */
const pathMoves = ({ files, name, root }) => {
	const paths = new Map();
	for (const file of files) {
		const segments = file.split("/");
		for (const [index, segment] of segments.entries()) {
			const path = segments.slice(0, index + 1).join("/");
			const next = renameText({ file: "", name, text: segment });
			if (next !== segment) {
				paths.set(path, join(dirname(path), next));
			}
		}
	}
	for (const [path, next] of paths) {
		if (existsSync(join(root, next))) {
			throw new Error(`workspace name: cannot rename ${path}, ${next} already exists.`);
		}
	}
	return [...paths].sort(([a], [b]) => b.split("/").length - a.split("/").length);
};

/**
 * Renames the text of `files`, then the files and folders themselves. Everything is computed before anything is written,
 * so a failure changes nothing. With `write: false` it only checks and counts.
 */
export const renameWorkspaces = ({ dropExample = false, files, keep, name, root, write = true }) => {
	const changed = [];
	if (name === "workspace") {
		return { changed: 0, renamed: [] };
	}
	for (const edit of boundaryFor(dropExample)) {
		if (!files.includes(edit.file)) {
			throw new Error(`workspace name: ${edit.file} is missing; update lib/workspace-name.mjs.`);
		}
	}
	const product = files.filter((file) => !UNTOUCHED.test(file));
	for (const file of product) {
		const buffer = readFileSync(join(root, file));
		if (buffer.includes(0)) {
			continue;
		}
		const before = buffer.toString("utf8");
		const renamed = renameText({ file, keep, name, text: boundaryEdit({ dropExample, file, root, text: before }) });
		const after = renamed.replaceAll(GUARD_KEY, "workspaceId");
		if (after !== before) {
			changed.push({ after, file });
		}
	}
	const moves = pathMoves({ files: product, name, root });
	if (write) {
		for (const { after, file } of changed) {
			writeFileSync(join(root, file), after);
		}
		for (const [path, next] of moves) {
			renameSync(join(root, path), join(root, dirname(path), basename(next)));
		}
	}
	return { changed: changed.length, renamed: moves.map(([path, next]) => `${path} -> ${next}`) };
};
