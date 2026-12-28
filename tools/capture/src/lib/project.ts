import fs from "node:fs";
import path from "node:path";
import { parseDocument } from "yaml";

export type ResolvedCaptureFile = {
	appFile: string;
	/** The file path as shown in messages: relative to the working directory when that is shorter. */
	displayFile: string;
	root: string;
};

const isFile = (target: string): boolean => {
	try {
		return fs.statSync(target).isFile();
	} catch {
		return false;
	}
};

const isDirectory = (target: string): boolean => {
	try {
		return fs.statSync(target).isDirectory();
	} catch {
		return false;
	}
};

/** SPEC 1: `--root`, else `CAPTURE_ROOT`, else the nearest folder at or above cwd with the stack marker. */
export const findProjectRoot = (cwd: string, explicit?: string): string => {
	if (explicit !== undefined) {
		return path.resolve(cwd, explicit);
	}
	if (process.env.CAPTURE_ROOT !== undefined && process.env.CAPTURE_ROOT !== "") {
		return path.resolve(cwd, process.env.CAPTURE_ROOT);
	}
	let dir = path.resolve(cwd);
	while (true) {
		if (fs.existsSync(path.join(dir, "gentlemans-stack.config.json")) || fs.existsSync(path.join(dir, ".git"))) {
			return dir;
		}
		const parent = path.dirname(dir);
		if (parent === dir) {
			return path.resolve(cwd);
		}
		dir = parent;
	}
};

const readAppName = (file: string): string | undefined => {
	try {
		const document = parseDocument(fs.readFileSync(file, "utf8"), { prettyErrors: false });
		if (document.errors.length > 0) {
			return undefined;
		}
		const raw: unknown = document.toJS();
		if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
			const { app } = raw as Record<string, unknown>;
			if (typeof app === "string") {
				return app;
			}
		}
		return undefined;
	} catch {
		return undefined;
	}
};

const childrenWithCapture = (folder: string): string[] => {
	if (!isDirectory(folder)) {
		return [];
	}
	return fs
		.readdirSync(folder, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => path.join(folder, entry.name, "capture.yaml"))
		.filter(isFile)
		.sort();
};

/** Every `capture.yaml` in the order of SPEC 1: cwd, root, `<root>/apps/*`, `<root>/packages/*`. */
export const findCaptureFiles = (root: string, cwd: string): string[] => {
	const candidates = [
		path.join(cwd, "capture.yaml"),
		path.join(root, "capture.yaml"),
		...childrenWithCapture(path.join(root, "apps")),
		...childrenWithCapture(path.join(root, "packages")),
	].filter(isFile);
	const seen = new Set<string>();
	const unique: string[] = [];
	for (const candidate of candidates) {
		const resolved = path.resolve(candidate);
		if (!seen.has(resolved)) {
			seen.add(resolved);
			unique.push(resolved);
		}
	}
	return unique;
};

const shownPath = (file: string, cwd: string): string => {
	const relative = path.relative(cwd, file);
	if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
		return file;
	}
	return relative;
};

/** Choose the capture.yaml for `app`, or explain what was found. Throws a usage error (exit 2). */
export const resolveCaptureFile = (options: { app?: string; cwd: string; root: string }): ResolvedCaptureFile => {
	const { app, cwd, root } = options;
	const files = findCaptureFiles(root, cwd);
	if (files.length === 0) {
		const error = new Error(`No capture.yaml found in ${root}, apps/* or packages/*.`);
		throw Object.assign(error, { exitCode: 2 });
	}
	const named = files.map((file) => ({ app: readAppName(file), file }));
	const names = named.map((entry) => entry.app ?? path.relative(root, entry.file));
	if (app !== undefined) {
		const match = named.find((entry) => entry.app === app);
		if (match === undefined) {
			const error = new Error(`No capture.yaml has app "${app}". Found: ${names.join(", ")}.`);
			throw Object.assign(error, { exitCode: 2 });
		}
		return { appFile: match.file, displayFile: shownPath(match.file, cwd), root };
	}
	if (files.length > 1) {
		const error = new Error(`Several apps have a capture.yaml (${names.join(", ")}). Pass --app=<name>.`);
		throw Object.assign(error, { exitCode: 2 });
	}
	const [only] = files;
	if (only === undefined) {
		const error = new Error(`No capture.yaml found in ${root}, apps/* or packages/*.`);
		throw Object.assign(error, { exitCode: 2 });
	}
	return { appFile: only, displayFile: shownPath(only, cwd), root };
};
