import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_FONTS_DIR, DEFAULT_TOKENS_FILE, tokenPaths } from "./identity.ts";

const roots: string[] = [];
const MISSING_FILE = /tokens\.file ".*" is not a file.*Set tokens\.file/u;
const OUTSIDE = /tokens\.file "\.\.\/tokens\.json" is outside the project/u;

/** A project folder with a brand.identity.json (merged with `extra`) and the given empty files and folders. */
const project = (extra: Record<string, unknown>, files: readonly string[], dirs: readonly string[]): string => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "token-paths-"));
	roots.push(root);
	fs.mkdirSync(path.join(root, "docs/brand"), { recursive: true });
	const identity = { colors: { accent: "ring", text: "text" }, font: "sans", mark: "mark.svg", name: "Acme", ...extra };
	fs.writeFileSync(path.join(root, "docs/brand/brand.identity.json"), JSON.stringify(identity));
	for (const file of files) {
		fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
		fs.writeFileSync(path.join(root, file), "{}");
	}
	for (const dir of dirs) {
		fs.mkdirSync(path.join(root, dir), { recursive: true });
	}
	return root;
};

afterEach(() => {
	for (const root of roots.splice(0)) {
		fs.rmSync(root, { force: true, recursive: true });
	}
});

describe("tokenPaths", () => {
	it("defaults to the stack's layout", () => {
		const root = project({}, [DEFAULT_TOKENS_FILE], [DEFAULT_FONTS_DIR]);
		expect(tokenPaths(root)).toEqual({ file: path.join(root, DEFAULT_TOKENS_FILE), fonts: path.join(root, DEFAULT_FONTS_DIR) });
	});

	it("uses the paths brand.identity.json sets", () => {
		const root = project(
			{ tokens: { file: "design/tokens.json", fonts: "design/fonts" } },
			["design/tokens.json"],
			["design/fonts"]
		);
		expect(tokenPaths(root)).toEqual({ file: path.join(root, "design/tokens.json"), fonts: path.join(root, "design/fonts") });
	});

	it("names the key to set when a path is missing", () => {
		const root = project({}, [], []);
		expect(() => tokenPaths(root)).toThrow(MISSING_FILE);
	});

	it("rejects a path outside the project", () => {
		const root = project({ tokens: { file: "../tokens.json" } }, [], []);
		expect(() => tokenPaths(root)).toThrow(OUTSIDE);
	});
});
