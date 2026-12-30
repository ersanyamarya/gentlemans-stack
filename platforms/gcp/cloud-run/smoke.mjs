// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Runs in the project `pack-smoke` installed: the linked bins find their files and the project's, in a dry run only.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

mkdirSync("services/api", { recursive: true });
mkdirSync("stub", { recursive: true });
writeFileSync("pnpm-workspace.yaml", "packages:\n");
writeFileSync("services/api/package.json", JSON.stringify({ version: "1.0.0" }));
// A generated service has one, for its image: the deploy must still find the project above it.
writeFileSync("services/api/pnpm-workspace.yaml", 'packages:\n  - "."\n  - "workspace_modules/@acme/*"\n');
writeFileSync(
	"services/api/cloud-run.config.sh",
	[
		"SERVICE_PORT=3000",
		"SERVICE_ALLOW_UNAUTHENTICATED=false",
		"SERVICE_ENV_VARS=(NODE_ENV=production)",
		"SERVICE_SECRET_REFS=()",
		"SERVICE_FILE_SECRETS=()",
		"SERVICE_ENV_SECRET_VALUES=()",
		"SERVICE_SECRET_LABELS=()",
		"SERVICE_SECRET_TAGS=()",
		"",
	].join("\n")
);
// Nothing here may reach Google Cloud, even if a dry run were broken.
for (const name of ["docker", "gcloud"]) {
	writeFileSync(`stub/${name}`, `#!/bin/sh\necho "${name} was run" >&2\nexit 9\n`, { mode: 0o755 });
}
const env = {
	...process.env,
	PATH: `${resolve("stub")}:${process.env.PATH}`,
	PROJECT_ID: "example",
	REGION: "us-central1",
	REPOSITORY: "main",
};
const run = (bin, args) => spawnSync(resolve("node_modules/.bin", bin), args, { cwd: "services/api", encoding: "utf8", env });

for (const [bin, args] of [
	["deploy-cloud-run", ["--dry-run", "api"]],
	["deploy-gcp", ["--all", "--service", "api", "--dry-run"]],
	// Its dry run still lists resources with gcloud, so only its link is checked here.
	["cleanup-gcp", ["--help"]],
]) {
	const { status, stderr, stdout } = run(bin, args);
	const output = `${stdout}${stderr}`;
	assert.equal(status, 0, `${bin}: ${output}`);
	assert.doesNotMatch(output, /was run/u, bin);
}
const deploy = run("deploy-cloud-run", ["--dry-run", "api"]);
assert.match(deploy.stderr, /\[dry-run\] gcloud run deploy api /u);
assert.match(deploy.stdout, /also tagged latest and 1\.0\.0/u);
