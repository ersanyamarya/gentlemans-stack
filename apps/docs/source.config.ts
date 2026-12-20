import { globSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "fumadocs-mdx/config";
import sitePages from "./site-pages.json";
import { referenceUrl } from "./src/lib/reference-path";
import { remarkRepoLinks } from "./src/lib/remark-repo-links";
import { remarkStripTitle } from "./src/lib/remark-strip-title";

// Nx and Vite both run from apps/docs.
const REPO_ROOT = path.resolve("../..");

// The pages of docs/ that go on the site, one list shared with scripts/checks/docs-lint.mjs. The plan, the template and the docs
// map stay off; every listed page needs a `title` and `description` in its frontmatter. src/lib/collections.ts repeats the list,
// because the Fumadocs macros need it as literals; collections.spec.ts keeps the two equal.
const DOCS_PAGES: string[] = sitePages;

// The root README, the local infrastructure README, the connectors overview and every package README, read in place and shown
// under Reference (the collection is in src/lib/collections.ts).
const REFERENCE_FILES = [
	"README.md",
	"LOCAL_INFRA/README.md",
	"connectors/README.md",
	...globSync("{apps,connectors,contracts,domains,libs,models,services,tools,ui-libs}/*/README.md", { cwd: REPO_ROOT }),
	...globSync("platforms/*/*/README.md", { cwd: REPO_ROOT }),
].sort();

// Files here are served from the site root.
const PUBLIC_DIR = "apps/docs/public/";

const siteUrl = (repoPath: string) => {
	if (path.posix.dirname(repoPath) === "docs" && DOCS_PAGES.includes(path.posix.basename(repoPath))) {
		return `/docs/${path.posix.basename(repoPath, ".md")}`;
	}
	return REFERENCE_FILES.includes(repoPath) ? referenceUrl(repoPath) : undefined;
};

export default defineConfig({
	mdxOptions: {
		remarkPlugins: (plugins) => [
			remarkStripTitle,
			[
				remarkRepoLinks,
				{
					githubBlobUrl: "https://github.com/ersanyamarya/gentlemans-stack/blob/main",
					githubRawUrl: "https://raw.githubusercontent.com/ersanyamarya/gentlemans-stack/main",
					// docs/diagrams is linked into apps/docs/public/diagrams, and the README's share card is in apps/docs/public, so
					// both load from the site, not from main.
					imageUrl: (repoPath: string) => {
						if (path.posix.dirname(repoPath) === "docs/diagrams") {
							return `/diagrams/${path.posix.basename(repoPath)}`;
						}
						return repoPath.startsWith(PUBLIC_DIR) ? `/${repoPath.slice(PUBLIC_DIR.length)}` : undefined;
					},
					repoRoot: REPO_ROOT,
					siteUrl,
				},
			],
			...plugins,
		],
	},
});
