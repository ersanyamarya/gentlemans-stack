/**
 * Find the project a script runs in and read its optional `gentlemans-stack.config.json`, so no script hardcodes a project's
 * names. The settings are `defaultApp` (the Flutter app used when none is named), `dockerBuilder` (the buildx builder for
 * multi-platform pushes), `orgId` (the organisation ID of new apps) and `scope` (the npm scope the generators give new
 * packages, such as "@acme"; without it they take it from the root package.json name). The record of how the project was made
 * (`answers`, `partVersions`, `product`, `stackVersion`) is allowed too.
 *
 * Used by: the Docker, Flutter, agent hook and bump scripts.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { findWorkspaceRoot } from "./workspace.mjs";

export const CONFIG_FILE = "gentlemans-stack.config.json";
const KEYS = ["defaultApp", "dockerBuilder", "orgId", "scope"];
// What `init-project` and `stack-scripts update` record; these scripts do not read them.
const RECORDED_KEYS = ["answers", "partVersions", "product", "stackVersion"];

/** The nearest folder at or above `from` with a pnpm-workspace.yaml, or `from` itself when there is none. */
export const findProjectRoot = (from = process.cwd()) => {
	const start = resolve(from);
	try {
		return findWorkspaceRoot(start);
	} catch {
		return start;
	}
};

/**
 * The project a script acts on: the one `stack-scripts` was called in, or else the repository that holds the script, so
 * `node scripts/...` works from any folder.
 */
export const projectRootOf = (scriptDir) => (process.env.STACK_SCRIPTS_COMMAND ? findProjectRoot() : resolve(scriptDir, "../.."));

export const readProjectConfig = (root) => {
	const file = join(root, CONFIG_FILE);
	if (!existsSync(file)) {
		return {};
	}
	const config = JSON.parse(readFileSync(file, "utf8"));
	if (config === null || typeof config !== "object" || Array.isArray(config)) {
		throw new Error(`${CONFIG_FILE} must hold a JSON object.`);
	}
	for (const [key, value] of Object.entries(config)) {
		if (RECORDED_KEYS.includes(key)) {
			continue;
		}
		if (!KEYS.includes(key)) {
			throw new Error(`Unknown key "${key}" in ${CONFIG_FILE}. The keys are ${KEYS.join(", ")}.`);
		}
		if (typeof value !== "string" || value === "") {
			throw new Error(`"${key}" in ${CONFIG_FILE} must be a non-empty string.`);
		}
	}
	return config;
};

/** The value of one setting, or an error that names the key and the flag that replaces it. */
export const requireSetting = ({ flag, key, root }) => {
	const value = readProjectConfig(root)[key];
	if (!value) {
		throw new Error(`No ${key}: set "${key}" in ${CONFIG_FILE} at the project root, or pass ${flag}.`);
	}
	return value;
};
