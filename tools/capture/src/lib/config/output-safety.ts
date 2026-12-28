import fs from "node:fs";
import path from "node:path";
import type { CaptureConfig } from "./types.ts";

/**
 * The path with every symbolic link resolved. A path that does not exist yet is resolved through its nearest existing
 * folder, so a new output folder behind a link is still seen where the link points.
 */
export const realPathOfNearest = (target: string): string => {
	let current = path.resolve(target);
	const tail: string[] = [];
	while (!fs.existsSync(current)) {
		const parent = path.dirname(current);
		if (parent === current) {
			break;
		}
		tail.unshift(path.basename(current));
		current = parent;
	}
	let real = current;
	try {
		real = fs.realpathSync(current);
	} catch {
		real = current;
	}
	return tail.length === 0 ? real : path.join(real, ...tail);
};

/**
 * SPEC 8.3: the output folder, after resolving symbolic links, must be inside the project root, and must not be the
 * root, an app folder, a parent of an app folder, or inside `.git`. Returns the message, or null when it is safe.
 */
export const checkOutputSafety = (config: CaptureConfig, appFile: string, root: string): string | null => {
	const resolved = realPathOfNearest(path.resolve(root, config.output));
	const resolvedRoot = realPathOfNearest(root);
	const appFolder = realPathOfNearest(path.dirname(path.resolve(appFile)));
	const appParent = path.dirname(appFolder);
	const insideRoot = resolved.startsWith(`${resolvedRoot}${path.sep}`);
	const inGit = resolved.split(path.sep).includes(".git");
	const unsafe = !insideRoot || resolved === resolvedRoot || resolved === appFolder || resolved === appParent || inGit;
	if (!unsafe) {
		return null;
	}
	return `output "${config.output}" resolves to ${resolved}, which is not a safe output folder`;
};
