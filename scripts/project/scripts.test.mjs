import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyIdentity, identityPlan } from "./lib/identity.mjs";
import { removeReleaseFlow } from "./lib/publishing.mjs";
import { applyScripts, REMOVED_PATHS, SCRIPT_COMMANDS } from "./lib/scripts.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path) => readFileSync(join(root, path), "utf8");
const DEPLOY_BIN = /run: pnpm exec deploy-cloud-run /u;
const PLATFORMS = /platforms\//u;
const NODE_SCRIPT = /node (?:\.\.\/\.\.\/)?scripts\/[\w/-]+\.mjs/u;

test("the list matches this repository", () => {
	assert.doesNotThrow(() => applyScripts({ root, write: false }));
});

for (const identity of ["better-auth", "firebase"]) {
	test(`the list matches this repository with what ${identity} removes skipped`, () => {
		assert.doesNotThrow(() => applyScripts({ removed: identityPlan(identity).paths, root, write: false }));
	});
}

test("every script the package ships is removed from a project", () => {
	const shipped = JSON.parse(read("tools/stack-scripts/package.json")).npmCopy.flatMap(({ files }) =>
		files.filter((file) => file.endsWith(".mjs") && file.includes("scripts/"))
	);

	assert.ok(shipped.length > 0);
	for (const file of shipped) {
		assert.ok(
			REMOVED_PATHS.some((path) => file.startsWith(`${path}/`)),
			file
		);
	}
});

test("every command is one the package has, running that file", () => {
	const bin = read("tools/stack-scripts/bin/stack-scripts.mjs");

	for (const [path, command] of Object.entries(SCRIPT_COMMANDS)) {
		const target = path.startsWith("scripts/") ? path.slice("scripts/".length) : `../${path}`;
		const key = command.includes("-") ? `"${command}"` : command;
		assert.ok(bin.includes(`\t${key}: "${target}",`), `${command} -> ${target}`);
	}
});

// In the order init-project runs them, on a copy of only the files these steps touch.
for (const identity of ["better-auth", "firebase"]) {
	test(`after ${identity}, the release flow and this list, no edited file calls a script that is gone`, () => {
		const project = mkdtempSync(join(tmpdir(), "project-scripts-"));
		const copy = (path) => {
			mkdirSync(dirname(join(project, path)), { recursive: true });
			cpSync(join(root, path), join(project, path), { recursive: true });
		};
		try {
			const plan = identityPlan(identity);
			const { edited } = applyScripts({ root, write: false });
			for (const path of [...edited, ...REMOVED_PATHS, ...applyIdentity({ plan, root, write: false }).edited, ...plan.paths]) {
				copy(path);
			}
			applyIdentity({ plan, root: project });
			removeReleaseFlow(project);
			applyScripts({ removed: plan.paths, root: project });

			for (const file of edited.filter((path) => existsSync(join(project, path)))) {
				assert.doesNotMatch(readFileSync(join(project, file), "utf8"), NODE_SCRIPT, file);
			}
			// A project has no `platforms/`: its deploy runs the bin of the installed package.
			const deploy = readFileSync(join(project, ".github/workflows/deploy-cloud-run.yml"), "utf8");
			assert.match(deploy, DEPLOY_BIN);
			assert.doesNotMatch(deploy, PLATFORMS);
		} finally {
			rmSync(project, { force: true, recursive: true });
		}
	});
}
