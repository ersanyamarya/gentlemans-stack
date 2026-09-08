import { existsSync, readFileSync } from "node:fs";
import { parse, resolve } from "node:path";
import { cwd, env } from "node:process";

export type PackageJsonContent = {
	name: string;
	version: string;
};

/**
 * Finds the nearest directory containing the provided identifier file.
 */
export const getProjectRoot = (identifierFile = "package.json", directory?: string): string | undefined => {
	let currentDirectory = resolve(directory ?? env.PWD ?? cwd());
	const { root } = parse(currentDirectory);

	while (currentDirectory !== root) {
		if (existsSync(resolve(currentDirectory, identifierFile))) {
			return currentDirectory;
		}

		currentDirectory = parse(currentDirectory).dir;
	}

	return existsSync(resolve(currentDirectory, identifierFile)) ? currentDirectory : undefined;
};

/**
 * Reads the package.json metadata from the nearest project root.
 */
export const getPackageJsonContent = (directory?: string): PackageJsonContent => {
	const projectRoot = getProjectRoot("package.json", directory);
	if (!projectRoot) {
		throw new Error("Project root not found");
	}

	const packageJsonPath = resolve(projectRoot, "package.json");
	if (!existsSync(packageJsonPath)) {
		throw new Error(`package.json 404 not found at ${packageJsonPath}`);
	}

	const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf-8")) as PackageJsonContent;
	return {
		name: packageJson.name,
		version: packageJson.version,
	};
};
