import path from "node:path";
import type { Nodes, Root } from "mdast";

export type RepoLinksOptions = {
	/** `https://github.com/<owner>/<repo>/blob/<branch>`, the prefix for files that are not on the site */
	githubBlobUrl: string;
	/** `https://raw.githubusercontent.com/<owner>/<repo>/<branch>`, the prefix for images, which a blob page cannot serve */
	githubRawUrl: string;
	/** the site URL of a repo image served from the site's public folder, or undefined to use the raw GitHub URL */
	imageUrl?: (repoPath: string) => string | undefined;
	/** absolute path of the repository root */
	repoRoot: string;
	/** the site URL of a repo-relative file, or undefined when the file is not a site page */
	siteUrl: (repoPath: string) => string | undefined;
};

const SCHEME = /^[a-z][a-z\d+.-]*:/iu;

const rewrite = (href: string, fromDir: string, options: RepoLinksOptions, isImage = false) => {
	if (SCHEME.test(href) || href.startsWith("#") || href.startsWith("/")) {
		return href;
	}
	const hashIndex = href.indexOf("#");
	const target = hashIndex === -1 ? href : href.slice(0, hashIndex);
	const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
	const repoPath = path
		.relative(options.repoRoot, path.resolve(fromDir, decodeURI(target)))
		.split(path.sep)
		.join("/");
	if (repoPath.startsWith("..")) {
		return href;
	}
	const imageUrl = isImage ? options.imageUrl?.(repoPath) : undefined;
	if (imageUrl) {
		return `${imageUrl}${hash}`;
	}
	const fileUrl = isImage ? `${options.githubRawUrl}/${repoPath}` : `${options.githubBlobUrl}/${repoPath}`;
	return `${options.siteUrl(repoPath) ?? fileUrl}${hash}`;
};

const visit = (node: Nodes, fromDir: string, options: RepoLinksOptions) => {
	if (node.type === "link" || node.type === "definition" || node.type === "image") {
		node.url = rewrite(node.url, fromDir, options, node.type === "image");
	}
	if ("children" in node) {
		for (const child of node.children) {
			visit(child, fromDir, options);
		}
	}
};

// Relative links in a page point at repo files. A link to another site page becomes its site URL (the router adds the
// base path); any other repo file becomes its GitHub URL (raw for images), so links that work on GitHub keep working on the site.
export const remarkRepoLinks = (options: RepoLinksOptions) => (tree: Root, file: { path?: string }) => {
	if (file.path) {
		visit(tree, path.dirname(file.path), options);
	}
};
