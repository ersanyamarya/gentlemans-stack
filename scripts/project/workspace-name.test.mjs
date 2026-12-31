import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { renameText } from "./lib/workspace-name.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const script = join(here, "init-project.mjs");
const GERMAN = "apps/web/messages/de.json";
const MISSING_RULE = /a German string with no rule/u;
const MONOREPO = /would rename a monorepo term/u;
const TWICE = /would hold the message "team_name" twice/u;
const BAD_NAME = /--workspace-name must be workspace, team, space, got "org"/u;
const FIREBASE = /--workspace-name needs better-auth sign-in/u;
const DOMAIN_WORD = /workspace/iu;
const rename = (text, { file = "a.ts", keep, name = "team" } = {}) => renameText({ file, keep, name, text });
const dryRun = (...args) => spawnSync("node", [script, "--dry-run", "--yes", "--slug", "demo-app", ...args], { encoding: "utf8" });

test("every case and plural is renamed, inside identifiers and routes too", () => {
	assert.equal(
		rename("const WORKSPACE_ID = useWorkspace(workspaceId); // /api/workspaces, workspace:delete, a workspace"),
		"const TEAM_ID = useTeam(teamId); // /api/teams, team:delete, a team"
	);
});

test("the monorepo's workspaces, other words with space in them and the user's answers stay", () => {
	const kept = [
		'"@acme/x": "workspace:*"',
		"pnpm add x --filter y --workspace",
		// biome-ignore lint/suspicious/noTemplateCurlyInString: VS Code's own variable, as a launch file holds it.
		"pnpm-workspace.yaml {workspaceRoot} ${workspaceFolder} GITHUB_WORKSPACE workspace_modules",
		"the nx-workspace skill and Nx Workspaces",
		"used by any workspace package",
		"**Workspace dependencies** and whitespace, namespace, space-y-4",
		"@my-workspace/app",
	].join("\n");

	assert.equal(rename(kept, { keep: ["my-workspace"], name: "space" }), kept);
});

test("names the published packages own stay", () => {
	const kept = 'attributes["workspace.id"] workspace.invites.accepted workspace_invites_accepted_total getWorkspaceId';

	assert.equal(rename(kept), kept);
	assert.equal(rename("workspace.id === id"), "team.id === id");
	assert.equal(rename("({ workspaceId: teamId }) =>"), "({ workspaceId: teamId }) =>");
	assert.equal(rename("({ a, workspaceId }) => ({ workspaceId: workspaceId })"), "({ a, teamId }) => ({ teamId: teamId })");
});

test("the lockfile renames only the project's own packages", () => {
	assert.equal(
		rename("'@nx/workspace': 1\n  models/workspace-model:\n    version: workspace:*", { file: "pnpm-lock.yaml" }),
		"'@nx/workspace': 1\n  models/team-model:\n    version: workspace:*"
	);
});

test("German gets the gender of the new noun", () => {
	const german = [
		'"a": "Arbeitsbereich löschen"',
		'"b": "Der Arbeitsbereich fehlt. Wähle einen Arbeitsbereich."',
		'"c": "Bereiche des Arbeitsbereichs, Aktiver Arbeitsbereich, in diesem Arbeitsbereich"',
	].join("\n");

	assert.equal(
		rename(german, { file: GERMAN }),
		'"a": "Team löschen"\n"b": "Das Team fehlt. Wähle ein Team."\n"c": "Bereiche des Teams, Aktives Team, in diesem Team"'
	);
	assert.equal(rename(german, { file: GERMAN, name: "space" }), german.replaceAll("Arbeitsbereich", "Space"));

	const plural = '"a": "Alle Arbeitsbereiche bleiben, in zwei Arbeitsbereichen."';
	assert.equal(rename(plural, { file: GERMAN }), '"a": "Alle Teams bleiben, in zwei Teams."');
	assert.equal(rename(plural, { file: GERMAN, name: "space" }), '"a": "Alle Spaces bleiben, in zwei Spaces."');
});

test("a German string without a rule, a renamed monorepo term and a doubled message fail the run", () => {
	assert.throws(() => rename('"a": "Neuer Arbeitsbereich"', { file: GERMAN }), MISSING_RULE);
	assert.throws(() => rename("add it to the workspace root"), MONOREPO);
	assert.throws(() => rename('{\n"ws_name": "",\n"workspace_name": ""\n}', { file: "apps/web/messages/en.json" }), TWICE);
});

for (const name of ["team", "space"]) {
	test(`a dry run against this repository renames files and text to ${name}`, () => {
		const result = dryRun("--workspace-name", name);

		assert.equal(result.status, 0, result.stderr);
		const { workspaceName } = JSON.parse(result.stdout);
		assert.ok(workspaceName.changed > 0);
		assert.ok(workspaceName.renamed.includes(`models/workspace-model -> models/${name}-model`));
		assert.deepEqual(
			workspaceName.renamed.filter((move) => DOMAIN_WORD.test(basenameOf(move))),
			[]
		);
	});
}

const basenameOf = (move) => move.split(" -> ")[1].split("/").at(-1);

test("the default changes nothing", () => {
	const { workspaceName } = JSON.parse(dryRun().stdout);

	assert.deepEqual(workspaceName, { changed: 0, name: "workspace", renamed: [] });
});

test("an unknown name, and a sign-in whose app is not renamed, are refused", () => {
	assert.match(dryRun("--workspace-name", "org").stderr, BAD_NAME);
	assert.match(dryRun("--workspace-name", "team", "--identity", "firebase").stderr, FIREBASE);
});

test("this repository still names what the published guard is given", () => {
	const guard = readFileSync(join(root, "libs/auth-iam/src/require-intent.middleware.ts"), "utf8");

	assert.ok(guard.includes("getWorkspaceId"));
	assert.ok(guard.includes("workspaceId: string"));
});
