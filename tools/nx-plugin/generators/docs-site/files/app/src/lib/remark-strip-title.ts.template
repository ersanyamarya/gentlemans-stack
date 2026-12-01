import type { Root } from "mdast";

// A page keeps its `# Title` line so GitHub shows it; the site renders the title from frontmatter, so drop the h1 here.
export const remarkStripTitle = () => (tree: Root) => {
	const index = tree.children.findIndex((node) => node.type !== "yaml");
	const first = tree.children[index];
	if (first?.type === "heading" && first.depth === 1) {
		tree.children.splice(index, 1);
	}
};
