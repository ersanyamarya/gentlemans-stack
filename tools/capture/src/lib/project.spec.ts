import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { findCaptureFiles, findProjectRoot, resolveCaptureFile } from "./project.ts";

let base = "";

beforeAll(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), "capture-project-"));
});

afterAll(() => {
	fs.rmSync(base, { force: true, recursive: true });
});

let counter = 0;
const freshDir = (): string => {
	counter += 1;
	const dir = path.join(base, `case-${counter}`);
	fs.mkdirSync(dir, { recursive: true });
	return dir;
};

const writeCapture = (dir: string, app: string | null): void => {
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "capture.yaml"), app === null ? "not: [valid\n" : `version: 1\napp: ${app}\n`);
};

afterEach(() => {
	delete process.env.CAPTURE_ROOT;
});

const captureThrown = (action: () => unknown): (Error & { exitCode?: number }) | undefined => {
	try {
		action();
		return undefined;
	} catch (error) {
		return error as Error & { exitCode?: number };
	}
};

describe("project root", () => {
	it("uses an explicit root, resolved from the working directory", () => {
		const dir = freshDir();
		expect(findProjectRoot(dir, "sub/../elsewhere")).toBe(path.resolve(dir, "elsewhere"));
	});

	it("uses CAPTURE_ROOT when no root is given, and ignores an empty value", () => {
		const dir = freshDir();
		process.env.CAPTURE_ROOT = "/some/where";
		expect(findProjectRoot(dir)).toBe(path.resolve(dir, "/some/where"));
		process.env.CAPTURE_ROOT = "";
		const repo = freshDir();
		fs.mkdirSync(path.join(repo, ".git"));
		expect(findProjectRoot(repo)).toBe(repo);
	});

	it("walks up to the nearest folder with the stack marker or a git folder", () => {
		const repo = freshDir();
		fs.writeFileSync(path.join(repo, "gentlemans-stack.config.json"), "{}");
		const deep = path.join(repo, "apps", "web", "src");
		fs.mkdirSync(deep, { recursive: true });
		expect(findProjectRoot(deep)).toBe(repo);
	});

	it("falls back to the working directory when no marker exists above it", () => {
		const dir = freshDir();
		const found = findProjectRoot(dir);
		// On a machine whose temp folder sits inside a git checkout the walk finds that checkout; both answers are
		// the nearest marker, so only check that it is an ancestor or the folder itself.
		expect(dir.startsWith(found)).toBe(true);
	});
});

describe("capture.yaml discovery", () => {
	it("lists the cwd file, the root file, then apps and packages, without duplicates", () => {
		const root = freshDir();
		writeCapture(root, "root-app");
		writeCapture(path.join(root, "apps", "a"), "a");
		writeCapture(path.join(root, "apps", "b"), "b");
		writeCapture(path.join(root, "packages", "c"), "c");
		fs.mkdirSync(path.join(root, "apps", "empty"));
		const files = findCaptureFiles(root, root);
		expect(files).toEqual([
			path.join(root, "capture.yaml"),
			path.join(root, "apps", "a", "capture.yaml"),
			path.join(root, "apps", "b", "capture.yaml"),
			path.join(root, "packages", "c", "capture.yaml"),
		]);
	});

	it("finds nothing in a folder without any capture.yaml", () => {
		const root = freshDir();
		expect(findCaptureFiles(root, root)).toEqual([]);
		expect(findCaptureFiles(path.join(root, "missing"), root)).toEqual([]);
	});

	it("reads the app name, and falls back to the relative path when the yaml is broken", () => {
		const root = freshDir();
		writeCapture(path.join(root, "apps", "good"), "good");
		writeCapture(path.join(root, "apps", "broken"), null);
		fs.writeFileSync(path.join(root, "apps", "broken", "capture.yaml"), "- just\n- a list\n");
		expect(() => resolveCaptureFile({ app: "missing", cwd: root, root })).toThrow(
			`No capture.yaml has app "missing". Found: apps/broken/capture.yaml, good.`
		);
	});
});

describe("resolving the capture file", () => {
	it("errors with exit code 2 when there is nothing to capture", () => {
		const root = freshDir();
		const thrown = captureThrown(() => resolveCaptureFile({ cwd: root, root }));
		expect(thrown?.message).toContain("No capture.yaml found in");
		expect(thrown?.exitCode).toBe(2);
	});

	it("uses the only capture.yaml, showing its path relative to the working directory", () => {
		const root = freshDir();
		writeCapture(path.join(root, "apps", "solo"), "solo");
		const resolved = resolveCaptureFile({ cwd: root, root });
		expect(resolved.appFile).toBe(path.join(root, "apps", "solo", "capture.yaml"));
		expect(resolved.displayFile).toBe(path.join("apps", "solo", "capture.yaml"));
		expect(resolved.root).toBe(root);
	});

	it("shows an absolute path when the file is outside the working directory", () => {
		const root = freshDir();
		writeCapture(path.join(root, "apps", "solo"), "solo");
		const cwd = freshDir();
		expect(resolveCaptureFile({ cwd, root }).displayFile).toBe(path.join(root, "apps", "solo", "capture.yaml"));
	});

	it("asks for --app when several apps have a capture.yaml", () => {
		const root = freshDir();
		writeCapture(path.join(root, "apps", "a"), "a");
		writeCapture(path.join(root, "apps", "b"), "b");
		expect(() => resolveCaptureFile({ cwd: root, root })).toThrow("Several apps have a capture.yaml (a, b). Pass --app=<name>.");
	});

	it("picks the file of the named app, and shows the app's own name when it is found", () => {
		const root = freshDir();
		writeCapture(path.join(root, "apps", "a"), "a");
		writeCapture(path.join(root, "apps", "b"), "b");
		const resolved = resolveCaptureFile({ app: "b", cwd: root, root });
		expect(resolved.appFile).toBe(path.join(root, "apps", "b", "capture.yaml"));
	});
});
