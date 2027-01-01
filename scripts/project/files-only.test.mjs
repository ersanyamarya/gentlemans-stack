import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
// Untracked files too, so a new file is checked before its first commit.
const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
	cwd: REPO,
	encoding: "utf8",
})
	.split("\0")
	.filter(Boolean);

/** The stack's public skill with what loads and tests it, and what coding sessions worked out about it: no project gets them. */
const STACK_ONLY =
	/^(?:skills\/|\.trail\/(?:cache|learnings)\/|\.claude\/(?:public-skills|evals\/triggers\/gentlemans-stack))|public-skill\.test/u;
/** What only the other sign-in method or the React app has, in the app product's own pages. */
const NOT_IN_THE_APP = /better_auth|todo-ui|passkey|Better Auth (?:sign|default|project|\(cookie)/iu;
const APP_PAGES = ["AGENTS.md", "README.md", "SECURITY.md", "apps/todo-mobile/README.md"];

/** The files `init-project --files-only` writes into a copy of this repository's tracked files, as `path hash` lines. */
const written = async (folder, args) => {
	const root = join(mkdtempSync(join(tmpdir(), "files-only-")), folder);
	try {
		for (const file of tracked.filter((path) => existsSync(join(REPO, path)))) {
			cpSync(join(REPO, file), join(root, file), { recursive: true, verbatimSymlinks: true });
		}
		const script = join(root, "scripts/project/init-project.mjs");
		await promisify(execFile)("node", [script, "--files-only", "--slug", "acme", ...args]);
		const files = readdirSync(root, { recursive: true, withFileTypes: true })
			.filter((entry) => !entry.isDirectory())
			.map((entry) => {
				const path = join(entry.parentPath, entry.name);
				const content = entry.isSymbolicLink() ? readlinkSync(path) : readFileSync(path);
				return `${relative(root, path)} ${createHash("sha256").update(content).digest("hex")}`;
			})
			.sort();
		const plugin = readFileSync(join(root, ".claude/.claude-plugin/plugin.json"), "utf8");
		const pages = Object.fromEntries(
			APP_PAGES.filter((page) => existsSync(join(root, page))).map((page) => [page, readFileSync(join(root, page), "utf8")])
		);
		return { files, git: existsSync(join(root, ".git")), pages, plugin: JSON.parse(plugin) };
	} finally {
		rmSync(dirname(root), { force: true, recursive: true });
	}
};

describe("init-project --files-only writes the same files twice", { concurrency: true }, () => {
	const runs = [
		[],
		["--drop-example"],
		["--no-sign-in"],
		["--workspace-name", "team"],
		["--product", "app"],
		["--product", "app", "--drop-example"],
	];
	for (const args of runs) {
		it(args.join(" ") || "with the defaults", async () => {
			// Different folder names, which must not reach any file.
			const [first, second] = await Promise.all([written("first", args), written("another-name", args)]);

			assert.equal(first.git, false, "no git init");
			assert.deepEqual(second.files, first.files);
			assert.deepEqual(
				first.files.filter((file) => STACK_ONLY.test(file)),
				[]
			);
			assert.equal(first.plugin.skills, undefined);
			const pages = Object.entries(args.includes("app") ? first.pages : {});
			assert.equal(pages.length, args.includes("app") ? APP_PAGES.length : 0);
			assert.deepEqual(
				pages.filter(([, text]) => NOT_IN_THE_APP.test(text)).map(([page, text]) => `${page}: ${NOT_IN_THE_APP.exec(text)[0]}`),
				[]
			);
		});
	}
});
