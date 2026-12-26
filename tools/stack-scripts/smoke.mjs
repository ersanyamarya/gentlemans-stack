// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Runs in the project `pack-smoke` installed: every command starts, and the scripts find this project's files, not the package's.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const bin = resolve("node_modules/.bin/stack-scripts");
const run = (args, cwd = ".") => spawnSync(bin, args, { cwd, encoding: "utf8" });
const output = (result) => `${result.stdout}${result.stderr}`;

const commands = execFileSync(bin, ["--help"], { encoding: "utf8" })
	.split("Commands:\n")[1]
	.trim()
	.split("\n")
	.map((line) => line.trim());
assert.ok(commands.includes("docker-build") && commands.includes("flutter-codegen"), commands.join());
for (const command of commands) {
	const result = run([command, "--help"]);
	assert.equal(result.status, 0, `${command}: ${output(result)}`);
	assert.match(result.stdout, new RegExp(`Usage: stack-scripts ${command}(?![\\w-])`, "u"), command);
}
assert.equal(run(["nope"]).status, 1);

writeFileSync("pnpm-workspace.yaml", "packages:\n");
mkdirSync("apps/shop", { recursive: true });
mkdirSync("services/api", { recursive: true });
writeFileSync("apps/shop/pubspec.yaml", "name: shop\nversion: 1.0.0+1\ndev_dependencies:\n  build_runner: ^2.0.0\n");
writeFileSync("services/api/package.json", JSON.stringify({ version: "1.0.0" }));

// A Flutter command, from a subfolder, finds apps/shop from the project root once the config names it.
const unnamed = run(["flutter-codegen", "--dry-run"], "services/api");
assert.match(output(unnamed), /set "defaultApp" in gentlemans-stack\.config\.json/u);
writeFileSync("gentlemans-stack.config.json", JSON.stringify({ defaultApp: "shop" }));
const codegen = run(["flutter-codegen", "--dry-run"], "services/api");
assert.equal(codegen.status, 0, output(codegen));

// docker-build asks for the builder it needs, then builds the service in the current folder with it.
mkdirSync("stub", { recursive: true });
writeFileSync("stub/docker", '#!/bin/sh\necho "docker $*"\n', { mode: 0o755 });
const env = {
	...process.env,
	DOCKER_IMAGE_NAME: "registry.example/api",
	DOCKER_PLATFORMS: "linux/amd64,linux/arm64",
	DOCKER_PUSH: "true",
	PATH: `${resolve("stub")}:${process.env.PATH}`,
};
const build = () => spawnSync(bin, ["docker-build", "api"], { cwd: "services/api", encoding: "utf8", env });
assert.match(output(build()), /set "dockerBuilder" in gentlemans-stack\.config\.json.*--builder <name>/u);
writeFileSync("gentlemans-stack.config.json", JSON.stringify({ dockerBuilder: "shop-multiarch" }));
const built = build();
assert.equal(built.status, 0, output(built));
assert.match(built.stdout, /--tag registry\.example\/api:1\.0\.0 --builder shop-multiarch --push/u);
