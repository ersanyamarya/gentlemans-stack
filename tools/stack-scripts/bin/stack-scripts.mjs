#!/usr/bin/env node
/**
 * The `stack-scripts <command>` bin of @gentlemans-stack/scripts. It runs one of the stack's scripts, which the package build
 * copies from `scripts/` (with the token generator from `ui-libs/design-tokens` and the skills from `.claude/skills`) into the package, in the current folder.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const COMMANDS = {
	bump: "release/bump-version.mjs",
	"check-built-links": "checks/check-built-links.mjs",
	"check-bundle-size": "checks/check-bundle-size.mjs",
	"check-iam-boundary": "checks/check-iam-boundary.mjs",
	"check-mutations": "checks/check-mutations.mjs",
	"decode-stack": "observability/decode-stack.mjs",
	"design-tokens": "../ui-libs/design-tokens/scripts/generate.mjs",
	"docker-build": "docker/build-docker-image.mjs",
	"docker-run": "docker/run-docker-image.mjs",
	"docker-sync-deps": "docker/sync-bundle-dependencies.mjs",
	"docs-lint": "checks/docs-lint.mjs",
	"flutter-build-bundles": "flutter/build-bundles.mjs",
	"flutter-build-check": "flutter/build-check.mjs",
	"flutter-build-release": "flutter/build-release.mjs",
	"flutter-bundle-fonts": "flutter/bundle-fonts.mjs",
	"flutter-codegen": "flutter/codegen.mjs",
	"flutter-e2e-web": "flutter/e2e-web.mjs",
	"flutter-filter-app-spec": "flutter/filter-app-spec.mjs",
	"flutter-firebase-setup": "flutter/firebase-setup.mjs",
	"flutter-generate-assets": "flutter/generate-assets.mjs",
	"flutter-prepare-web-deploy": "flutter/prepare-web-deploy.mjs",
	"flutter-rename-app": "flutter/rename-app.mjs",
	"flutter-run-all": "flutter/run-all.mjs",
	"flutter-stop-hook": "agent-hooks/flutter-stop.mjs",
	"flutter-sync-api-schema": "flutter/sync-api-schema.mjs",
	"keep-source-maps": "observability/keep-source-maps.mjs",
	"prepare-static-deploy": "web/prepare-static-deploy.mjs",
	"review-focus": "checks/review-focus.mjs",
	"serve-static": "checks/serve-static.mjs",
	skills: "project/sync-skills.mjs",
	update: "project/update-from-stack.mjs",
	"worktree-env": "infra/worktree-env.mjs",
};

const [command, ...args] = process.argv.slice(2);

if (!Object.hasOwn(COMMANDS, command ?? "")) {
	const help = command === undefined || command === "--help" || command === "-h";
	const usage = `Usage: stack-scripts <command> [options]\n\nRun a command with --help for its options.\n\nCommands:\n${Object.keys(
		COMMANDS
	)
		.map((name) => `  ${name}`)
		.join("\n")}`;
	if (help) {
		console.log(usage);
		process.exit(0);
	}
	console.error(`Unknown command: ${command}\n\n${usage}`);
	process.exit(1);
}

const result = spawnSync(process.execPath, [join(import.meta.dirname, "..", "scripts", COMMANDS[command]), ...args], {
	env: { ...process.env, STACK_SCRIPTS_COMMAND: command },
	stdio: "inherit",
});
process.exit(result.status ?? 1);
