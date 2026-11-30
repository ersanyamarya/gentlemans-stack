import type { Root } from "mdast";
import { describe, expect, it } from "vitest";
import { remarkRepoLinks } from "./remark-repo-links";

const REPO_ROOT = "/repo";
const GITHUB = "https://github.com/owner/repo/blob/main";
const SITE_PAGES: Record<string, string> = {
	"docs/backlog.md": "/docs/backlog",
	"libs/auth/README.md": "/docs/reference/auth",
};

const rewrite = (url: string, filePath = "/repo/docs/backlog.md") => {
	const tree: Root = {
		children: [{ children: [{ children: [{ type: "text", value: "x" }], type: "link", url }], type: "paragraph" }],
		type: "root",
	};
	remarkRepoLinks({ githubBlobUrl: GITHUB, repoRoot: REPO_ROOT, siteUrl: (repoPath) => SITE_PAGES[repoPath] })(tree, {
		path: filePath,
	});
	const [paragraph] = tree.children;
	return paragraph?.type === "paragraph" && paragraph.children[0]?.type === "link" ? paragraph.children[0].url : undefined;
};

describe("remarkRepoLinks", () => {
	it("turns a link to another site page into its site URL, keeping the hash", () => {
		expect(rewrite("../libs/auth/README.md#usage")).toBe("/docs/reference/auth#usage");
		expect(rewrite("../../docs/backlog.md", "/repo/libs/auth/README.md")).toBe("/docs/backlog");
	});

	it("sends a repo file that is not on the site to GitHub", () => {
		expect(rewrite("learnings.md")).toBe(`${GITHUB}/docs/learnings.md`);
		expect(rewrite("../AGENTS.md#commands")).toBe(`${GITHUB}/AGENTS.md#commands`);
		expect(rewrite("../services/iam-service/README.md")).toBe(`${GITHUB}/services/iam-service/README.md`);
	});

	it("leaves external, absolute, anchor and out-of-repo links alone", () => {
		for (const url of ["https://example.com", "mailto:a@b.c", "/docs/backlog", "#heading", "../../outside.md"]) {
			expect(rewrite(url)).toBe(url);
		}
	});

	it("rewrites reference-style link definitions too", () => {
		const tree: Root = { children: [{ identifier: "a", label: "a", type: "definition", url: "learnings.md" }], type: "root" };
		remarkRepoLinks({ githubBlobUrl: GITHUB, repoRoot: REPO_ROOT, siteUrl: () => undefined })(tree, {
			path: "/repo/docs/backlog.md",
		});
		expect(tree.children[0]).toMatchObject({ url: `${GITHUB}/docs/learnings.md` });
	});
});
