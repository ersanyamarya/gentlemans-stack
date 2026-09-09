import { execFileSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
