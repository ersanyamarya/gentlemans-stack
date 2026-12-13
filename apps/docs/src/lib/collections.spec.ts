import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitePages from "../../site-pages.json";
import { referenceTitle } from "./reference-title";

// The Fumadocs macros read `files` as literals, so src/lib/collections.ts repeats the lists that the rest of the repo reads
// (site-pages.json for docs-lint, a glob for the READMEs). These tests fail when a copy drifts.
const source = readFileSync(path.join(import.meta.dirname, "collections.ts"), "utf8");
const REPO_ROOT = path.resolve(import.meta.dirname, "../../../..");

const QUOTED = /"(?<literal>[^"]+)"/gu;
const DOCS_FILES = /docs: \{\s*files: \[(?<files>[\s\S]*?)\]/u;
const REFERENCE_FILES = /reference = defineCollections\(\{[\s\S]*?files: \[(?<files>[\s\S]*?)\]/u;

const literalsOf = (block: string) => [...block.matchAll(QUOTED)].map((match) => match[1]);

describe("collections.ts", () => {
	it("lists exactly the pages of site-pages.json", () => {
		const block = DOCS_FILES.exec(source)?.[1] ?? "";
		expect(literalsOf(block)).toEqual(sitePages);
	});

	it("matches every README that the Reference section lists", () => {
		const block = REFERENCE_FILES.exec(source)?.[1] ?? "";
		const patterns = literalsOf(block);
		expect(patterns.length).toBeGreaterThan(0);
		const files = patterns.flatMap((pattern) => globSync(pattern, { cwd: REPO_ROOT }));
		expect(files).toContain("README.md");
		expect(files).toContain("libs/auth/README.md");
		expect(files.every((file) => file.endsWith("README.md"))).toBe(true);
		expect(files.some((file) => file.includes("node_modules"))).toBe(false);
	});
});

describe("referenceTitle", () => {
	it("names a package README after its folder", () => {
		expect(referenceTitle("libs/auth/README.md")).toBe("auth");
		expect(referenceTitle("../../libs/server-setup/README.md")).toBe("server-setup");
	});

	it("uses the listed exceptions", () => {
		expect(referenceTitle("README.md")).toBe("Gentleman's Stack");
		expect(referenceTitle("../../LOCAL_INFRA/README.md")).toBe("Local infrastructure");
		expect(referenceTitle("platforms/gcp/auth-firebase/README.md")).toBe("@gentlemans-stack/auth-firebase");
	});
});
