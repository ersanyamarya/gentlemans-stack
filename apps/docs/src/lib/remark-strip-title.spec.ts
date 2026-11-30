import type { Root } from "mdast";
import { describe, expect, it } from "vitest";
import { remarkStripTitle } from "./remark-strip-title";

const heading = (depth: 1 | 2, value: string) => ({
	children: [{ type: "text" as const, value }],
	depth,
	type: "heading" as const,
});
const paragraph = { children: [{ type: "text" as const, value: "Body" }], type: "paragraph" as const };

const strip = (tree: Root) => {
	remarkStripTitle()(tree);
	return tree.children.map((node) => node.type);
};

describe("remarkStripTitle", () => {
	it("drops a leading h1", () => {
		expect(strip({ children: [heading(1, "Backlog"), paragraph], type: "root" })).toEqual(["paragraph"]);
	});

	it("drops the h1 after frontmatter and keeps the frontmatter", () => {
		expect(
			strip({ children: [{ type: "yaml", value: "title: Backlog" }, heading(1, "Backlog"), paragraph], type: "root" })
		).toEqual(["yaml", "paragraph"]);
	});

	it("keeps a leading h2 and an h1 that is not first", () => {
		expect(strip({ children: [heading(2, "Intro"), heading(1, "Later")], type: "root" })).toEqual(["heading", "heading"]);
		expect(strip({ children: [paragraph, heading(1, "Later")], type: "root" })).toEqual(["paragraph", "heading"]);
	});

	it("leaves an empty page alone", () => {
		expect(strip({ children: [], type: "root" })).toEqual([]);
	});
});
