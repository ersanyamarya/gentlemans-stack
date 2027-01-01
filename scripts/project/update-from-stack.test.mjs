// biome-ignore-all lint/performance/useTopLevelRegex: each pattern is read once, beside the assertion that uses it
// biome-ignore-all lint/suspicious/noMisplacedAssertion: the helpers assert on behalf of the test that calls them
// `stack-scripts update` end to end: the real init-project on three fixture versions of this repository, tagged in a temporary
// git repository. `pnpm` is a stub, so no copy installs or formats, and the typed confirmations run in a real pseudo-terminal.
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import {
	appendFileSync,
	chmodSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { applyChanges, choosePart, compareVersions, contractsWarning, PARTS, securityNotes } from "./lib/update.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CLI = join(REPO, "scripts/project/update-from-stack.mjs");
const execute = promisify(execFile);

const PTY = `
import json, os, pty, sys
answers = json.loads(sys.argv[1])
pid, fd = pty.fork()
if pid == 0:
    os.execvp(sys.argv[2], sys.argv[2:])
output, seen = b"", 0
while True:
    try:
        chunk = os.read(fd, 4096)
    except OSError:
        break
    if not chunk:
        break
    output += chunk
    for index, (question, answer) in enumerate(answers):
        at = output.find(question.encode(), seen)
        if at != -1:
            os.write(fd, (answer + "\\r").encode())
            seen = at + len(question)
            answers.pop(index)
            break
status = os.waitpid(pid, 0)[1]
sys.stdout.buffer.write(output)
sys.exit(os.waitstatus_to_exitcode(status))
`;

let temp;
let source;
let template;
let env;

const git = (cwd, ...args) =>
	execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], {
		cwd,
		encoding: "utf8",
	});
const read = (root, path) => readFileSync(join(root, path), "utf8");
const write = (root, path, text) => {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), text);
};
const edit = (root, path, from, to) => {
	const text = read(root, path);
	assert.ok(text.includes(from), `${path} no longer holds ${from}`);
	write(root, path, text.replace(from, to));
};
const commit = (root, message) => {
	git(root, "add", "--all");
	git(root, "commit", "--quiet", "--no-verify", "--message", message);
};
const release = (version, change) => {
	edit(source, "package.json", /"version": "[^"]+"/u.exec(read(source, "package.json"))[0], `"version": "${version}"`);
	change();
	commit(source, version);
	git(source, "tag", `v${version}`);
};

/** A committed copy of the generated project for one test, so tests do not change each other's. */
const project = () => {
	const root = join(mkdtempSync(join(temp, "case-")), "project");
	cpSync(template, root, { recursive: true, verbatimSymlinks: true });
	return root;
};
const dirty = (root) => git(root, "status", "--porcelain").trim();
const changedInParts = (root) =>
	dirty(root)
		.split("\n")
		.filter((line) => PARTS.some((part) => line.includes(`${part.path}/`)));

const update = (root, args, { input } = {}) =>
	spawnSync(process.execPath, [CLI, "--source", source, ...args], { cwd: root, encoding: "utf8", env, input });
/** Runs in a pseudo-terminal and types each answer when its question shows. */
const atTerminal = async (root, args, answers, extra = {}) => {
	const command = ["-c", PTY, JSON.stringify(answers), process.execPath, CLI, "--source", source, ...args];
	try {
		return (await execute("python3", command, { cwd: root, env: { ...env, ...extra }, timeout: 120_000 })).stdout;
	} catch (error) {
		// A run that leaves conflicts exits 1.
		// biome-ignore lint/suspicious/noConditionalExpect: any other exit code fails the test
		assert.equal(error.code, 1, `${error.message}\n${error.stdout}`);
		return error.stdout;
	}
};

const IAM_README = "services/iam-service/README.md";
const WEB = "apps/acme-web-app";
const APPLY = ["Apply these changes? [y/N]", "y"];
const ENGINE = "lib/core/sync/retry_policy.dart";
// The one thing the `pnpm` stub cannot skip: an app product's rename, run with the generator of this repository.
const RENAME = `
const { createRequire } = require("node:module");
const repo = createRequire(${JSON.stringify(join(REPO, "package.json"))});
const { flushChanges, FsTree } = repo("nx/src/generators/tree");
const { mobileAppRenameGenerator } = repo("./tools/nx-plugin/generators/mobile-app-rename/generator.js");
const [name, ...flags] = process.argv.slice(process.argv.indexOf("todo-mobile"));
const options = Object.fromEntries(flags.filter((flag) => flag.includes("=")).map((flag) => flag.slice(2).split("=")));
const tree = new FsTree(process.cwd(), false);
mobileAppRenameGenerator(tree, { ...options, name, skipFlutter: true }).then(() =>
	flushChanges(process.cwd(), tree.listChanges())
);
`;
const takeIam = ([first, second, third]) => [
	APPLY,
	["Update the design system?", "n"],
	["Update the email templates?", ""],
	["Update the iam-service (sign-in and workspaces)?", first],
	["Apply these changes to the iam-service", second],
	['Type "iam-service" to confirm:', third],
];

before(async () => {
	temp = mkdtempSync(join(tmpdir(), "update-test-"));
	source = join(temp, "stack");
	const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		cwd: REPO,
		encoding: "utf8",
	})
		.split("\0")
		.filter((file) => file && existsSync(join(REPO, file)));
	for (const file of files) {
		cpSync(join(REPO, file), join(source, file), { recursive: true, verbatimSymlinks: true });
	}
	git(source, "init", "--quiet");
	// A background gc would move objects while a test clones.
	git(source, "config", "gc.auto", "0");
	release("9.0.0", () => {
		write(source, "fixture/conflict.txt", "one\nstack line\nthree\n");
		write(source, "fixture/gone.txt", "removed later\n");
		write(source, "fixture/gone-but-edited.txt", "removed later\n");
		write(source, "fixture/removed-here.txt", "one\n");
		write(source, "fixture/clean.txt", "one\n");
	});
	release("9.0.1", () => {
		write(source, "fixture/conflict.txt", "one\nstack line, changed by the stack\nthree\n");
		write(source, "fixture/clean.txt", "two\n");
		write(source, "fixture/removed-here.txt", "two\n");
		rmSync(join(source, "fixture/gone.txt"));
		rmSync(join(source, "fixture/gone-but-edited.txt"));
		write(source, "apps/todo-ui/src/fixture-new.ts", "export const added = true;\n");
		appendFileSync(join(source, IAM_README), "\nFixed in 9.0.1.\n");
		appendFileSync(join(source, "ui-libs/design-system/README.md"), "\nNew in 9.0.1.\n");
		appendFileSync(join(source, "apps/email-templates/README.md"), "\nNew in 9.0.1.\n");
		appendFileSync(join(source, "apps/todo-mobile", ENGINE), "\n// Engine change in 9.0.1.\n");
		appendFileSync(join(source, "apps/todo-mobile/lib/core/sync/sync_state.dart"), "\n// State change in 9.0.1.\n");
		edit(
			source,
			"CHANGELOG.md",
			"## 1.4.0",
			"## 9.0.1\n\n### Copied files\n\n- Security: `services/iam-service` refuses a stolen session.\n- Other change.\n\n## 1.4.0"
		);
	});
	release("9.0.2", () => appendFileSync(join(source, IAM_README), "\nAlso new in 9.0.2.\n"));

	const bin = join(temp, "bin");
	write(temp, "rename.cjs", RENAME);
	write(
		temp,
		"bin/pnpm",
		`#!/bin/sh\ncase "$*" in *mobile-app-rename*) exec "${process.execPath}" "${join(temp, "rename.cjs")}" "$@" ;; esac\nexit 0\n`
	);
	// Stubs: an app product is made with Flutter, which this test must not need.
	for (const command of ["dart", "flutter"]) {
		write(temp, `bin/${command}`, "#!/bin/sh\nexit 0\n");
	}
	// A full init-project run first asks npm for the fixture versions, which were never published.
	write(temp, "bin/npm", `#!/bin/sh\necho "\${2##*@}"\n`);
	for (const command of ["dart", "flutter", "npm", "pnpm"]) {
		chmodSync(join(bin, command), 0o755);
	}
	env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, STACK_SCRIPTS_COMMAND: "update" };
	for (const name of ["AGENT", "AI_AGENT", "CI", "CLAUDECODE", "CODEX_SANDBOX", "CURSOR_AGENT", "GEMINI_CLI", "OPENCODE"]) {
		delete env[name];
	}

	template = join(temp, "project");
	git(temp, "clone", "--quiet", "--no-local", "--branch", "v9.0.0", source, template);
	rmSync(join(template, ".git"), { force: true, recursive: true });
	await execute(process.execPath, [
		join(template, "scripts/project/init-project.mjs"),
		"--files-only",
		"--slug",
		"acme",
		"--drop-example",
		"--workspace-name",
		"team",
	]);
	git(template, "init", "--quiet");
	write(template, "fixture/conflict.txt", "one\nstack line, changed by the project\nthree\n");
	write(template, "fixture/gone-but-edited.txt", "removed later\nbut edited\n");
	rmSync(join(template, "fixture/removed-here.txt"));
	edit(template, IAM_README, "\n", "\nThe project's own line.\n");
	edit(template, "package.json", '"version": "9.0.0"', '"version": "0.3.0"');
	commit(template, "project");
});

after(() => rmSync(temp, { force: true, recursive: true }));

describe("a normal run", () => {
	let root;
	let result;
	before(() => {
		root = project();
		result = update(root, ["--to", "9.0.1", "--yes"]);
	});

	it("merges the stack's changes and keeps the project's edits", () => {
		assert.equal(result.status, 1, `a conflict exits 1\n${result.stdout}${result.stderr}`);
		assert.equal(read(root, "fixture/clean.txt"), "two\n");
		assert.match(read(root, "fixture/conflict.txt"), /<<<<<<< yours\nstack line, changed by the project\n/u);
		assert.match(result.stdout, /Conflicts to solve[^\n]*\n\s+conflict\s+fixture\/conflict\.txt/u);
	});

	it("deletes what the stack deleted and reports what it cannot decide", () => {
		assert.equal(existsSync(join(root, "fixture/gone.txt")), false);
		assert.equal(read(root, "fixture/gone-but-edited.txt"), "removed later\nbut edited\n");
		assert.match(result.stdout, /fixture\/gone-but-edited\.txt {2}\(the stack deleted it, you edited it\)/u);
		assert.equal(existsSync(join(root, "fixture/removed-here.txt")), false);
		assert.match(result.stdout, /fixture\/removed-here\.txt {2}\(you removed it, the stack changed it\)/u);
	});

	it("follows the renamed app folder and does not bring the example back", () => {
		assert.equal(existsSync(join(root, `${WEB}/src/fixture-new.ts`)), true);
		assert.equal(existsSync(join(root, "apps/todo-ui")), false);
		assert.equal(existsSync(join(root, "services/todo-service")), false);
	});

	it("keeps the project's own version in a manifest", () => {
		const manifest = JSON.parse(read(root, "package.json"));
		assert.equal(manifest.version, "0.3.0");
		assert.doesNotMatch(read(root, "package.json"), /<<<<<<</u);
	});

	it("leaves the owned parts as they were and says so, security fixes first", () => {
		assert.deepEqual(changedInParts(root), []);
		assert.match(result.stdout, /WARNING: the stack changed parts that your project owns/u);
		for (const part of PARTS) {
			assert.match(result.stdout, new RegExp(`Left out: ${part.label.replaceAll(/[()]/gu, "\\$&")}`, "u"));
		}
		assert.match(result.stdout, /Security fixes[^\n]*\n\s+9\.0\.1: Security: `services\/iam-service` refuses/u);
		assert.equal(result.stdout.match(/refuses a stolen session/gu).length, 1, "only under the part it names");
	});

	it("records the new version, and the old one for each part", () => {
		const config = JSON.parse(read(root, "gentlemans-stack.config.json"));
		assert.equal(config.stackVersion, "9.0.1");
		assert.deepEqual(config.partVersions, { "design-system": "9.0.0", "email-templates": "9.0.0", "iam-service": "9.0.0" });
	});

	it("takes a skipped part later, from the version it was left at", async () => {
		commit(root, "update");
		const output = await atTerminal(root, ["--to", "9.0.2"], takeIam(["y", "y", "iam-service"]));
		const readme = read(root, IAM_README);
		assert.match(readme, /The project's own line\./u, output);
		assert.match(readme, /Fixed in 9\.0\.1\./u);
		assert.match(readme, /Also new in 9\.0\.2\./u);
		assert.match(output, /\+Fixed in 9\.0\.1\./u, "the diff is shown");
		const config = JSON.parse(read(root, "gentlemans-stack.config.json"));
		assert.deepEqual(config.partVersions, { "design-system": "9.0.0", "email-templates": "9.0.0" });
	});
});

describe("nothing but a typed confirmation at a terminal writes an owned part", { concurrency: true }, () => {
	const piped = "y\ny\ny\ndesign-system\ny\ny\nemail-templates\ny\ny\niam-service\n";
	for (const [title, args, input] of [
		["--yes", ["--yes"], undefined],
		["--yes with answers piped in", ["--yes"], piped],
		["answers piped in", [], piped],
		["no terminal and no flags", [], ""],
	]) {
		it(title, () => {
			const root = project();
			const result = update(root, ["--to", "9.0.1", ...args], { input });
			assert.deepEqual(changedInParts(root), [], result.stdout + result.stderr);
			assert.equal(dirty(root) === "", !args.includes("--yes"), "without --yes or a terminal nothing is written");
		});
	}

	for (const [title, answers] of [
		["no at the first question", ["n", "y", "iam-service"]],
		["no at the second", ["y", "n", "iam-service"]],
		["no name typed", ["y", "y", "y"]],
		["another part's name", ["y", "y", "design-system"]],
	]) {
		it(title, async () => {
			const root = project();
			const output = await atTerminal(root, ["--to", "9.0.1"], takeIam(answers));
			assert.deepEqual(changedInParts(root), [], output);
			assert.equal(read(root, "fixture/clean.txt"), "two\n", "the rest is still applied");
		});
	}

	it("all three answers at a terminal take that part and no other", async () => {
		const root = project();
		const output = await atTerminal(root, ["--to", "9.0.1"], takeIam(["y", "y", "iam-service"]));
		assert.deepEqual(
			changedInParts(root).map((line) => line.trim()),
			[`M ${IAM_README}`],
			output
		);
	});

	it("an agent's terminal is not asked", async () => {
		const root = project();
		const output = await atTerminal(root, ["--to", "9.0.1"], takeIam(["y", "y", "iam-service"]), { CLAUDECODE: "1" });
		assert.deepEqual(changedInParts(root), [], output);
		assert.match(output, /CLAUDECODE is set/u);
	});

	it("no answer is asked for without a terminal", async () => {
		assert.equal(await choosePart({ ask: undefined, part: PARTS[0] }), false);
	});
});

describe("what stops before writing", () => {
	it("uncommitted work, --dry-run and a no to the changes write nothing", async () => {
		const root = project();
		write(root, "notes.txt", "mine\n");
		const refused = update(root, ["--yes"]);
		assert.equal(refused.status, 1);
		assert.match(refused.stderr, /notes\.txt/u);
		assert.equal(dirty(root), "?? notes.txt");

		rmSync(join(root, "notes.txt"));
		const dry = update(root, ["--dry-run"]);
		assert.match(dry.stdout, /Stack 9\.0\.0 -> 9\.0\.2[\s\S]*Dry run: nothing was written\./u);
		assert.equal(dirty(root), "");

		await atTerminal(root, [], [["Apply these changes? [y/N]", "n"]]);
		assert.equal(dirty(root), "");
	});

	it("a version that has no tag", () => {
		const result = update(project(), ["--to", "9.9.9", "--yes"]);
		assert.equal(result.status, 1);
		assert.match(result.stderr, /Cannot download v9\.9\.9/u);
	});

	it("a path that leads out of the project or into an owned part through a link", () => {
		const root = mkdtempSync(join(temp, "guard-"));
		const outside = mkdtempSync(join(temp, "outside-"));
		mkdirSync(join(root, "services/iam-service"), { recursive: true });
		symlinkSync(outside, join(root, "out"));
		symlinkSync("services/iam-service", join(root, "alias"));
		const entry = { content: Buffer.from("x"), executable: false, link: false };
		const changes = ["out/a.txt", "alias/a.txt", "SERVICES/IAM-service/a.txt", "../a.txt"].map((path) => ({
			action: "add",
			entry,
			path,
		}));

		const refused = applyChanges({ changes, root });

		assert.equal(refused.length, 4);
		assert.equal(existsSync(join(outside, "a.txt")), false);
		assert.equal(existsSync(join(root, "services/iam-service/a.txt")), false);
		assert.equal(existsSync(join(root, "../a.txt")), false);
	});
});

describe("an app product", () => {
	const MOBILE = "apps/acme-mobile";
	let root;
	let result;

	before(async () => {
		root = join(temp, "app-project");
		git(temp, "clone", "--quiet", "--no-local", "--branch", "v9.0.0", source, root);
		rmSync(join(root, ".git"), { force: true, recursive: true });
		const made = ["--yes", "--keep-git", "--product", "app", "--allow-guests", "--slug", "acme"];
		await execute(process.execPath, [join(root, "scripts/project/init-project.mjs"), ...made], { env });
		git(root, "init", "--quiet");
		write(root, `${MOBILE}/${ENGINE}`, `// The project's own line.\n${read(root, `${MOBILE}/${ENGINE}`)}`);
		commit(root, "project");
		result = update(root, ["--to", "9.0.1", "--yes"]);
	});

	it("merges the stack's change into an edited engine file, in the renamed app", () => {
		const engine = read(root, `${MOBILE}/${ENGINE}`);
		assert.match(engine, /^\/\/ The project's own line\.\n/u, result.stdout + result.stderr);
		assert.match(engine, /\/\/ Engine change in 9\.0\.1\./u);
		assert.doesNotMatch(engine, /<<<<<<</u);
		assert.match(result.stdout, new RegExp(`merge +${MOBILE}/${ENGINE}`, "u"));
	});

	it("takes an engine file the project did not edit, and keeps the guest setting", () => {
		assert.match(read(root, `${MOBILE}/lib/core/sync/sync_state.dart`), /State change in 9\.0\.1/u);
		assert.match(read(root, `${MOBILE}/lib/core/config/guest_config.dart`), /const allowGuests = true;/u);
		assert.equal(existsSync(join(root, "apps/todo-mobile")), false);
	});
});

describe("versions and security notes", () => {
	it("orders versions, a prerelease before its release", () => {
		assert.deepEqual(["1.10.0", "1.9.0", "1.9.0-rc.1"].sort(compareVersions), ["1.9.0-rc.1", "1.9.0", "1.10.0"]);
	});

	it("takes only the security lines of the releases in between", () => {
		const notes =
			"## 3.0.0\n### Copied files\n- Security: c\n## 2.0.0\n### Added\n- Security: not copied\n### Copied files\n- **Security:** b\n- other\n## 1.0.0\n### Copied files\n- Security: a";
		assert.deepEqual(securityNotes({ from: "1.0.0", notes, to: "2.0.0" }), ["2.0.0: **Security:** b"]);
	});

	it("warns that iam-service must follow a change to the contracts", () => {
		const [iam, other] = [PARTS.find(({ name }) => name === "iam-service"), PARTS[0]];
		const contracts = [{ path: "contracts/workspace-contracts/src/workspace.contract.ts" }];

		assert.match(contractsWarning({ changes: contracts, part: iam }), /pnpm verify can fail/u);
		assert.equal(contractsWarning({ changes: [{ path: "README.md" }], part: iam }), undefined);
		assert.equal(contractsWarning({ changes: contracts, part: other }), undefined);
	});
});
