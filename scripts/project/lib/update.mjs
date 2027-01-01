/**
 * The work behind `stack-scripts update`: make the project twice in temporary folders, from the version it started on and from
 * the new one, with the recorded answers, and merge the difference into the project.
 *
 * The owned parts (design system, email templates, iam-service) are copied once and then belong to the project. They are written
 * only when `choosePart` got all three answers from a person at a terminal. Nothing is written before every question is answered,
 * and nothing is written outside the project root.
 *
 * Used by: `scripts/project/update-from-stack.mjs` and its tests.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { sortCopiedFiles } from "./copied-files.mjs";

export const DEFAULT_SOURCE = "https://github.com/ersanyamarya/gentlemans-stack.git";

export const PARTS = [
	{ label: "design system", name: "design-system", path: "ui-libs/design-system" },
	{ label: "email templates", name: "email-templates", path: "apps/email-templates" },
	{ label: "iam-service (sign-in and workspaces)", name: "iam-service", path: "services/iam-service" },
];

const CONFIG_FILE = "gentlemans-stack.config.json";
// Lockfiles follow from the manifests, skills have their own command, and the config is updated key by key.
const NOT_MERGED = /^(?:pnpm-lock\.yaml|(?:.*\/)?pubspec\.lock|\.claude\/skills\/.*|gentlemans-stack\.config\.json)$/u;
// The sign-in each product is made with.
const IDENTITY_OF = { app: "firebase", web: "better-auth" };
// One folder per app, service or package.
const PACKAGE_DIR = /^(?:apps|connectors|contracts|domains|libs|models|platforms|services|tools|ui-libs)\/[^/]+(?=\/)/u;
const VERSION = /^(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)(?<pre>-[\w.]+)?$/u;
const RELEASE_TAG = /refs\/tags\/v(?<version>\d+\.\d+\.\d+)$/gmu;
const RELEASE_HEADING = /^## \[?(?<version>\d+\.\d+\.\d+[\w.-]*)\]?/u;
const SECURITY = /^- \*{0,2}security\b/iu;
// The top-level key of a manifest, which sits one indent in.
const MANIFEST_VERSION = /^(?:\t| {2})"version": "[^"]*"/mu;
const MAX_BUFFER = 268_435_456;

export const compareVersions = (a, b) => {
	const parse = (version) => {
		const found = VERSION.exec(version)?.groups;
		if (!found) {
			throw new Error(`"${version}" is not a version like 1.2.3.`);
		}
		return found;
	};
	const [left, right] = [parse(a), parse(b)];
	for (const key of ["major", "minor", "patch"]) {
		if (left[key] !== right[key]) {
			return Number(left[key]) - Number(right[key]);
		}
	}
	// A prerelease comes before its release.
	if (!(left.pre && right.pre)) {
		return (left.pre ? -1 : 0) - (right.pre ? -1 : 0);
	}
	return left.pre.localeCompare(right.pre, "en", { numeric: true });
};

const git = (cwd, args, options = {}) =>
	execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: MAX_BUFFER, stdio: ["ignore", "pipe", "pipe"], ...options });

export const latestVersion = (source) => {
	const versions = [...git(process.cwd(), ["ls-remote", "--tags", "--refs", "--", source]).matchAll(RELEASE_TAG)].map(
		(match) => match.groups.version
	);
	if (versions.length === 0) {
		throw new Error(`${source} has no release tag like v1.2.3.`);
	}
	return versions.sort(compareVersions).at(-1);
};

export const assertCleanTree = (root) => {
	let status;
	try {
		status = git(root, ["status", "--porcelain", "--untracked-files=all"]);
	} catch (error) {
		throw new Error(`${root} is not a git repository. Commit the project first, so you can see and undo what changes.`, {
			cause: error,
		});
	}
	if (status.trim() !== "") {
		throw new Error(`Commit or stash your work first; these files are not committed:\n${status.trimEnd()}`);
	}
};

export const readConfig = (root) => {
	const file = join(root, CONFIG_FILE);
	const config = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
	if (!(config.answers && config.stackVersion && config.product)) {
		throw new Error(
			`${CONFIG_FILE} records no stackVersion, product and answers, so the files cannot be made again. Only projects made by init-project can be updated.`
		);
	}
	if (config.answers.identity !== IDENTITY_OF[config.product]) {
		throw new Error(
			`Only a web product with Better Auth or an app product with Firebase can be updated, not "${config.product}" with "${config.answers.identity}".`
		);
	}
	return config;
};

/**
 * The recorded answers as `init-project` flags. `full` is a normal run instead of one that only writes files: only that renames
 * the Flutter app.
 */
export const initArgs = ({ answers, product }, { full = false } = {}) => [
	...(full ? ["--yes", "--keep-git"] : ["--files-only"]),
	"--product",
	product,
	"--slug",
	answers.slug,
	"--scope",
	answers.scope,
	"--name",
	answers.name,
	"--org-id",
	answers.orgId,
	"--repo",
	answers.repo,
	...(answers.dropExample ? ["--drop-example"] : []),
	...(answers.allowGuests ? ["--allow-guests"] : []),
	// Without sign-in there are no workspaces to name, and init-project refuses the flag.
	...(answers.signIn ? ["--workspace-name", answers.workspaceName] : ["--no-sign-in"]),
];

const childEnv = () => {
	const { STACK_SCRIPTS_COMMAND, ...env } = process.env;
	// A copy's git hooks and its packages' install scripts have nothing to do here.
	return { ...env, LEFTHOOK: "0", NX_DAEMON: "false", pnpm_config_ignore_scripts: "true" };
};

const run = ({ args, command, cwd, label }) => {
	const result = spawnSync(command, args, { cwd, encoding: "utf8", env: childEnv(), maxBuffer: MAX_BUFFER });
	if (result.status !== 0) {
		throw new Error(`${label} failed:\n${result.error?.message ?? `${result.stdout}${result.stderr}`.slice(-4000)}`);
	}
};

const insideRoot = (root, path) => {
	const rest = relative(root, path);
	return rest !== ".." && !rest.startsWith(`..${sep}`) && resolve(root, rest) === path;
};

const entryOf = ({ content, executable = false, link = false }) => ({
	content,
	executable,
	hash: `${link ? "link" : executable}:${createHash("sha256").update(content).digest("hex")}`,
	link,
});

/** `{ hash, content, executable, link }` of one path, without following a link; undefined when there is no file. */
const readEntry = (root, path) => {
	let stat;
	try {
		stat = lstatSync(join(root, path));
	} catch {
		return;
	}
	if (stat.isDirectory()) {
		return;
	}
	const link = stat.isSymbolicLink();
	const content = link ? Buffer.from(readlinkSync(join(root, path))) : readFileSync(join(root, path));
	// biome-ignore lint/suspicious/noBitwiseOperators: the owner's execute bit of a file mode
	const executable = !link && (stat.mode & 0o100) !== 0;
	return entryOf({ content, executable, link });
};

/**
 * A manifest's version is the project's own: every release changes it in the stack, so both copies take the project's before
 * they are compared.
 */
const keepOwnVersion = ({ copies, here }) => {
	for (const [path, ours] of here) {
		const version = path.endsWith("package.json") ? MANIFEST_VERSION.exec(ours.content.toString())?.[0] : undefined;
		for (const copy of version ? copies : []) {
			const entry = copy.get(path);
			if (entry) {
				const content = Buffer.from(entry.content.toString().replace(MANIFEST_VERSION, () => version));
				copy.set(path, entryOf({ ...entry, content }));
			}
		}
	}
};

/**
 * The files of one version of the stack as this project would have been made from it, formatted and synced like a normal run.
 * Returns the folder and the paths in it that are merged.
 */
const makeCopy = ({ config, folder, full, log, source, version }) => {
	const tag = `v${version}`;
	log(`Making the project from ${tag}...`);
	try {
		git(process.cwd(), [
			"-c",
			"advice.detachedHead=false",
			"clone",
			"--quiet",
			"--no-local",
			"--depth",
			"1",
			"--branch",
			tag,
			"--",
			source,
			folder,
		]);
	} catch (error) {
		throw new Error(`Cannot download ${tag} from ${source}:\n${error.stderr ?? error.message}`, { cause: error });
	}
	const script = join(folder, "scripts/project/init-project.mjs");
	if (!(existsSync(script) && readFileSync(script, "utf8").includes("--files-only"))) {
		throw new Error(`${tag} has no init-project with --files-only, so its files cannot be made again. Nothing was changed.`);
	}
	const changelog = join(folder, "CHANGELOG.md");
	const notes = existsSync(changelog) ? readFileSync(changelog, "utf8") : "";
	// A download has no history, and init-project lists files through git when there is one.
	rmSync(join(folder, ".git"), { force: true, recursive: true });
	run({ args: [script, ...initArgs(config, { full })], command: process.execPath, cwd: folder, label: `init-project of ${tag}` });
	// A full run has installed, synced and formatted already.
	if (!full) {
		run({
			args: ["install", "--no-frozen-lockfile", "--ignore-scripts"],
			command: "pnpm",
			cwd: folder,
			label: `pnpm install for ${tag}`,
		});
		run({ args: ["nx", "sync"], command: "pnpm", cwd: folder, label: `pnpm nx sync for ${tag}` });
		// Lint findings that remain also exit non-zero; init-project goes on in the same case.
		if (spawnSync("pnpm", ["fix"], { cwd: folder, env: childEnv(), stdio: "ignore" }).status !== 0) {
			log(`  pnpm fix reported findings in the copy of ${tag}.`);
		}
	}
	git(folder, ["init", "--quiet"]);
	const paths = git(folder, ["-c", "core.excludesFile=/dev/null", "ls-files", "-z", "--others", "--exclude-standard"])
		.split("\0")
		.filter((path) => path && !NOT_MERGED.test(path));
	return { folder, notes, paths };
};

const partOf = (path) => PARTS.find((part) => path.toLowerCase().startsWith(`${part.path}/`));

const mergeText = ({ base, ours, theirs, work }) => {
	if ([base, ours, theirs].some((entry) => entry?.link || entry?.content.includes(0))) {
		return;
	}
	const files = [ours, base, theirs].map((entry, index) => {
		const file = join(work, `merge-${index}`);
		writeFileSync(file, entry?.content ?? "");
		return file;
	});
	const result = spawnSync("git", ["merge-file", "-p", "-L", "yours", "-L", "old stack", "-L", "new stack", ...files], {
		maxBuffer: MAX_BUFFER,
	});
	// The exit status is the number of conflicts; above 127 it is an error.
	if (result.status === null || result.status > 127) {
		return;
	}
	return { conflicts: result.status, content: result.stdout };
};

/**
 * What taking `next` over `base` does to the project: `changes` to write and `kept`, the files that stay as they are although
 * the stack changed them, each with the reason.
 */
export const planUpdate = ({ base, next, root, work }) => {
	const read = (copy) => new Map(copy.paths.map((path) => [path, readEntry(copy.folder, path)]));
	const before = read(base);
	const after = read(next);
	const here = new Map();
	for (const path of new Set([...before.keys(), ...after.keys()])) {
		const entry = readEntry(root, path);
		if (entry) {
			here.set(path, entry);
		}
	}
	keepOwnVersion({ copies: [before, after], here });
	const list = (entries) => [...entries].map(([path, entry]) => ({ hash: entry.hash, path }));
	const sorted = sortCopiedFiles({ newFiles: list(after), oldFiles: list(before), projectFiles: list(here) });
	const changes = [];
	const kept = sorted.deletedHere.map((path) => ({ path, reason: "you removed it, the stack changed it" }));
	const gone = new Set(
		[...before.keys()].map((path) => PACKAGE_DIR.exec(path)?.[0]).filter((dir) => dir && !existsSync(join(root, dir)))
	);
	for (const path of sorted.add) {
		// A project that removed or renamed a whole package does not get one new file of it back.
		if (gone.has(PACKAGE_DIR.exec(path)?.[0])) {
			kept.push({ path, reason: "new in the stack, in a folder you removed or renamed" });
		} else {
			changes.push({ action: "add", entry: after.get(path), path });
		}
	}
	changes.push(...sorted.update.map((path) => ({ action: "update", entry: after.get(path), path })));
	changes.push(...sorted.delete.map((path) => ({ action: "delete", path })));
	for (const path of sorted.merge) {
		const theirs = after.get(path);
		if (!theirs) {
			kept.push({ path, reason: "the stack deleted it, you edited it" });
			continue;
		}
		const ours = here.get(path);
		const merged = mergeText({ base: before.get(path), ours, theirs, work });
		if (!merged) {
			kept.push({ path, reason: "both changed a binary file or a link; take the new one by hand" });
			continue;
		}
		const executable = before.get(path)?.executable === theirs.executable ? ours.executable : theirs.executable;
		if (!merged.content.equals(ours.content) || executable !== ours.executable) {
			changes.push({
				action: merged.conflicts > 0 ? "conflict" : "merge",
				entry: { content: merged.content, executable, link: false },
				path,
			});
		}
	}
	const byPath = (a, b) => a.path.localeCompare(b.path);
	return { changes: changes.sort(byPath), kept: kept.sort(byPath) };
};

/**
 * Where a change to `path` would really land. Refuses a path whose folders lead out of the project, or into an owned part
 * that was not confirmed, whether through a link or a different spelling.
 */
const writable = ({ allowed, path, root }) => {
	const realRoot = realpathSync.native(root);
	let existing = dirname(join(realRoot, path));
	const missing = [];
	while (!existsSync(existing)) {
		missing.unshift(relative(dirname(existing), existing));
		existing = dirname(existing);
	}
	const target = join(realpathSync.native(existing), ...missing, path.split("/").at(-1));
	const landing = relative(realRoot, target).split(sep).join("/");
	const part = partOf(landing);
	if (!insideRoot(realRoot, target) || landing.split("/").includes(".git")) {
		return { reason: "it leads outside the project" };
	}
	if (part && !allowed.includes(part.name)) {
		return { reason: `it leads into the ${part.label}` };
	}
	return { target };
};

const linkStaysInside = ({ entry, root, target }) =>
	!entry.link || insideRoot(realpathSync.native(root), resolve(dirname(target), entry.content.toString()));

/** Writes the changes. `allowed` names the owned parts that were confirmed. Returns the changes it refused. */
export const applyChanges = ({ allowed = [], changes, root }) => {
	const refused = [];
	for (const { action, entry, path } of changes) {
		const { reason, target } = writable({ allowed, path, root });
		if (!target) {
			refused.push({ path, reason });
			continue;
		}
		if (entry && !linkStaysInside({ entry, root, target })) {
			refused.push({ path, reason: "the new link points outside the project" });
			continue;
		}
		// Removed first, so a link at the path is replaced and never written through.
		rmSync(target, { force: true });
		if (action === "delete") {
			continue;
		}
		mkdirSync(dirname(target), { recursive: true });
		if (entry.link) {
			symlinkSync(entry.content.toString(), target);
		} else {
			writeFileSync(target, entry.content);
			chmodSync(target, entry.executable ? 0o755 : 0o644);
		}
	}
	return refused;
};

/** The diff of what a part's changes would do to the project's files. */
export const diffOf = ({ changes, root, work }) => {
	const folder = mkdtempSync(join(work, "diff-"));
	const put = (side, path, content) => {
		mkdirSync(dirname(join(folder, side, path)), { recursive: true });
		writeFileSync(join(folder, side, path), content);
		return `${side}/${path}`;
	};
	return changes
		.map(({ action, entry, path }) => {
			const current = action === "add" ? undefined : readEntry(root, path);
			const left = current ? put("a", path, current.content) : "/dev/null";
			const right = entry ? put("b", path, entry.content) : "/dev/null";
			const { stdout } = spawnSync("git", ["diff", "--no-index", "--no-ext-diff", "--no-prefix", "--", left, right], {
				cwd: folder,
				encoding: "utf8",
				maxBuffer: MAX_BUFFER,
			});
			return `\n${action.toUpperCase()} ${path}\n${stdout}`;
		})
		.join("");
};

/** The security lines under "Copied files" of every release after `from` up to `to`, from the new version's changelog. */
export const securityNotes = ({ from, notes, to }) => {
	const found = [];
	let version;
	let copiedFiles = false;
	for (const line of notes.split("\n")) {
		if (line.startsWith("## ")) {
			version = RELEASE_HEADING.exec(line)?.groups.version;
			copiedFiles = false;
		} else if (line.startsWith("### ")) {
			copiedFiles = line.slice(4).trim() === "Copied files";
		} else if (
			copiedFiles &&
			version &&
			SECURITY.test(line) &&
			compareVersions(version, from) > 0 &&
			compareVersions(version, to) <= 0
		) {
			found.push(`${version}: ${line.slice(2)}`);
		}
	}
	return found;
};

/** iam-service implements the contracts, so leaving it behind a change to them can stop the project from compiling. */
export const contractsWarning = ({ changes, part }) =>
	part.name === "iam-service" && changes.some(({ path }) => path.startsWith("contracts/"))
		? "  This update also changes contracts/, which it implements: without it, pnpm verify can fail."
		: undefined;

/**
 * Three answers from a person: take this part, apply what was shown, and the part's name. Anything else leaves it. `ask` is only
 * given when there is a terminal; without it no part is ever chosen.
 */
export const choosePart = async ({ ask, diff, part, show }) => {
	if (!ask) {
		return false;
	}
	const yes = (text) => ["y", "yes"].includes(text.trim().toLowerCase());
	if (!yes(await ask(`Update the ${part.label}? [y/N] `))) {
		return false;
	}
	show(diff());
	if (!yes(await ask(`Apply these changes to the ${part.label}? [y/N] `))) {
		return false;
	}
	return (await ask(`Type "${part.name}" to confirm: `)).trim() === part.name;
};

const writeConfig = ({ newConfig, partVersions, root, stackVersion }) => {
	const file = join(root, CONFIG_FILE);
	const text = readFileSync(file, "utf8");
	const config = { ...newConfig, ...JSON.parse(text), stackVersion };
	const behind = Object.entries(partVersions).sort(([a], [b]) => a.localeCompare(b));
	// JSON leaves an undefined key out.
	config.partVersions = behind.length > 0 ? Object.fromEntries(behind) : undefined;
	const indent = text.includes("\n\t") ? "\t" : 2;
	const sorted = Object.fromEntries(Object.entries(config).sort(([a], [b]) => a.localeCompare(b)));
	const next = `${JSON.stringify(sorted, null, indent)}\n`;
	if (next !== text) {
		writeFileSync(file, next);
	}
};

const lines = (entries) =>
	entries
		.map(({ action, path, reason }) => `  ${action ? action.padEnd(9) : ""}${path}${reason ? `  (${reason})` : ""}`)
		.join("\n");

const outsideParts = (entry) => !partOf(entry.path);

const report = ({ changes, from, kept, notes, parts, source, target, versionOf, log }) => {
	log(`\nStack ${from} -> ${target}, from ${source}`);
	log(changes.length > 0 ? `\nChanges:\n${lines(changes)}` : "\nNo changes outside the owned parts.");
	if (kept.length > 0) {
		log(`\nLeft as they are, look at these yourself:\n${lines(kept)}`);
	}
	if (parts.length > 0) {
		log("\nWARNING: the stack changed parts that your project owns. They are left out unless you choose them below.");
	}
	for (const { changes: partChanges, kept: partKept, part } of parts) {
		// A line that names another owned part is that part's.
		const security = securityNotes({ from: versionOf(part), notes, to: target }).filter(
			(line) => line.includes(part.name) || !PARTS.some((other) => line.includes(other.name))
		);
		log(`\n  ${part.label} (${part.path}, at ${versionOf(part)}): ${partChanges.length + partKept.length} file(s)`);
		log(
			security.length > 0
				? `  Security fixes in the copied files (leaving this part out keeps its fixes away):\n${security.map((line) => `    ${line}`).join("\n")}`
				: "  The changelog marks no security fix. Leaving the part out keeps any fix in it away."
		);
		const warning = contractsWarning({ changes, part });
		if (warning) {
			log(warning);
		}
	}
};

const chooseParts = async ({ ask, log, parts, root, work }) => {
	const chosen = [];
	for (const plan of parts) {
		const left = plan.kept.length > 0 ? `\nLeft as they are:\n${lines(plan.kept)}\n` : "";
		// biome-ignore lint/performance/noAwaitInLoops: one question at a time
		const taken = await choosePart({
			ask: plan.changes.length > 0 ? ask : undefined,
			diff: () => `${diffOf({ changes: plan.changes, root, work })}${left}`,
			part: plan.part,
			show: log,
		});
		if (taken) {
			chosen.push(plan);
		} else if (plan.changes.length > 0) {
			log(`Left out: ${plan.part.label}.${ask ? "" : " Only a person at a terminal can choose it."}`);
		}
	}
	return chosen;
};

/** The owned parts that stay behind `target`. A part the stack did not change is as new as the rest. */
const partsLeftBehind = ({ chosen, parts, present, target, versionOf }) =>
	Object.fromEntries(
		present
			.filter((part) => parts.some((plan) => plan.part === part) && !chosen.some((plan) => plan.part === part))
			.map((part) => [part.name, versionOf(part)])
			.filter(([, version]) => version !== target)
	);

/** The changes outside the owned parts, and each owned part's own, from the version that part was last updated to. */
const planAll = ({ behind, config, from, full, log, root, source, target, versionOf, work }) => {
	const copies = new Map();
	const copy = (version) => {
		if (!copies.has(version)) {
			copies.set(version, makeCopy({ config, folder: join(work, version), full, log, source, version }));
		}
		return copies.get(version);
	};
	const next = copy(target);
	const main = target === from ? { changes: [], kept: [] } : planUpdate({ base: copy(from), next, root, work });
	const parts = behind
		.map((part) => {
			const plan = planUpdate({ base: copy(versionOf(part)), next, root, work });
			const inside = (entry) => partOf(entry.path) === part;
			return { changes: plan.changes.filter(inside), kept: plan.kept.filter(inside), part };
		})
		.filter((plan) => plan.changes.length + plan.kept.length > 0);
	return { changes: main.changes.filter(outsideParts), kept: main.kept.filter(outsideParts), next, parts };
};

const summarize = ({ log, refused, writing }) => {
	if (refused.length > 0) {
		log(`\nNot written:\n${lines(refused)}`);
	}
	const conflicts = writing.filter((change) => change.action === "conflict");
	if (conflicts.length > 0) {
		log(`\nConflicts to solve (look for <<<<<<<):\n${lines(conflicts)}`);
	}
	log(`\nWrote ${writing.length - refused.length} file(s). Nothing is committed.`);
	log("Next: pnpm install, then pnpm verify. Skills are updated by: pnpm exec stack-scripts skills");
	return { conflicts: conflicts.length };
};

/**
 * `ask` answers the questions about owned parts and is set only for a person at a terminal. `confirmMain` answers whether to
 * apply the other changes. `log` prints.
 */
export const updateProject = async ({ ask, confirmMain, dryRun, log, root, source, to }) => {
	const config = readConfig(root);
	assertCleanTree(root);
	const from = config.stackVersion;
	const target = to ?? latestVersion(source);
	if (compareVersions(target, from) < 0) {
		throw new Error(`The project is at ${from}; ${target} is older. Going back is not supported.`);
	}
	const versionOf = (part) => config.partVersions?.[part.name] ?? from;
	const present = PARTS.filter((part) => existsSync(join(root, part.path)));
	const behind = present.filter((part) => compareVersions(target, versionOf(part)) > 0);
	if (target === from && behind.length === 0) {
		log(`Up to date at ${from}.`);
		return { conflicts: 0 };
	}
	// The project's Flutter app was renamed and formatted with Flutter, so the copies are too. A project made with
	// --skip-install still has apps/todo-mobile.
	const full = config.product === "app" && !existsSync(join(root, "apps/todo-mobile"));
	if (full && spawnSync("flutter", ["--version"], { stdio: "ignore" }).status !== 0) {
		throw new Error("Updating an app product needs Flutter on your PATH, to make its app the way yours was made.");
	}

	const work = mkdtempSync(join(tmpdir(), "stack-update-"));
	try {
		const { changes, kept, next, parts } = planAll({ behind, config, from, full, log, root, source, target, versionOf, work });
		report({ changes, from, kept, log, notes: next.notes, parts, source, target, versionOf });
		if (dryRun) {
			for (const { changes: partChanges, kept: partKept, part } of parts) {
				log(`\n${part.name}:\n${lines([...partChanges, ...partKept])}`);
			}
			log("\nDry run: nothing was written.");
			return { conflicts: 0 };
		}
		if (changes.length > 0 && !(await confirmMain())) {
			log("\nNothing was written.");
			return { conflicts: 0 };
		}
		const chosen = await chooseParts({ ask, log, parts, root, work });

		// Every question is answered; from here on the project is written.
		assertCleanTree(root);
		const writing = [...changes, ...chosen.flatMap((plan) => plan.changes)];
		const refused = applyChanges({ allowed: chosen.map(({ part }) => part.name), changes: writing, root });
		const partVersions = partsLeftBehind({ chosen, parts, present, target, versionOf });
		const newConfig = JSON.parse(readFileSync(join(next.folder, CONFIG_FILE), "utf8"));
		writeConfig({ newConfig, partVersions, root, stackVersion: target });
		return summarize({ log, refused, writing });
	} finally {
		rmSync(work, { force: true, recursive: true });
	}
};
