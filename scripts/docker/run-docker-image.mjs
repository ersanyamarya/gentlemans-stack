/**
 * Run a service's Docker image locally.
 *
 * Publishes the service port (`<NAME>_API_PORT` from `.env`, else 3000) and loads the environment variables from `.env`.
 *
 * Used by: the `docker:run` target of `todo-service`, `iam-service` and `todo-ui`.
 */
import { execFileSync } from "node:child_process";
import { accessSync, constants, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Run a service's Docker image locally, publishing the service port (`<NAME>_API_PORT` from .env, else 3000) and loading env vars from .env.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/docker/run-docker-image.mjs <image-name>",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const [, , imageName, ...options] = process.argv;

if (!imageName) {
	throw new Error("Usage: node scripts/docker/run-docker-image.mjs <image-name>");
}

if (options.length > 0) {
	throw new Error(`Unsupported options: ${options.join(", ")}`);
}

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const environmentFile = resolve(workspaceRoot, ".env");

accessSync(environmentFile, constants.R_OK);

// A service listens on `<IMAGE_NAME>_API_PORT` from the env file (todo-service -> TODO_SERVICE_API_PORT); the web app image uses 3000.
const portVariable = `${imageName.toUpperCase().replaceAll("-", "_")}_API_PORT`;
const port = readFileSync(environmentFile, "utf8").match(new RegExp(`^${portVariable}=(\\d+)\\s*$`, "mu"))?.[1] ?? "3000";

execFileSync("docker", ["run", "--rm", "--env-file", environmentFile, "--publish", `${port}:${port}`, imageName], {
	stdio: "inherit",
});
