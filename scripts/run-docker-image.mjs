import { execFileSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "./lib/help.mjs";

const HELP = {
	description: "Run a service's Docker image locally, publishing port 3000 and loading env vars from .env.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/run-docker-image.mjs <image-name>",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const [, , imageName, ...options] = process.argv;

if (!imageName) {
	throw new Error("Usage: node scripts/run-docker-image.mjs <image-name>");
}

if (options.length > 0) {
	throw new Error(`Unsupported options: ${options.join(", ")}`);
}

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const environmentFile = resolve(workspaceRoot, ".env");

accessSync(environmentFile, constants.R_OK);

execFileSync("docker", ["run", "--rm", "--env-file", environmentFile, "--publish", "3000:3000", imageName], {
	stdio: "inherit",
});
