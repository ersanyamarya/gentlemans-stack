import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPackageJsonContent, getProjectRoot } from "./project-root";

const MISSING_FILE = "no-such-file.spec-only";

describe("project root", () => {
	let root: string;
	let nested: string;

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "project-root-"));
		nested = join(root, "src", "lib");
		mkdirSync(nested, { recursive: true });
		writeFileSync(join(root, "package.json"), JSON.stringify({ name: "outer", private: true, version: "1.2.3" }));
	});

	afterEach(() => {
		vi.unstubAllEnvs();
		rmSync(root, { force: true, recursive: true });
	});

	it("walks up to the nearest folder that holds the file", () => {
		expect(getProjectRoot("package.json", nested)).toBe(root);

		writeFileSync(join(root, "src", "package.json"), "{}");
		expect(getProjectRoot("package.json", nested)).toBe(join(root, "src"));
	});

	it("starts from the working directory when no folder is given", () => {
		vi.stubEnv("PWD", nested);

		expect(getProjectRoot()).toBe(root);
	});

	it("answers undefined when no parent folder holds the file", () => {
		expect(getProjectRoot(MISSING_FILE, nested)).toBeUndefined();
	});

	it("reads only the name and version of the nearest package.json", () => {
		expect(getPackageJsonContent(nested)).toEqual({ name: "outer", version: "1.2.3" });
	});
});
