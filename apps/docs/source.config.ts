import { globSync } from "node:fs";
import path from "node:path";
import {
	type DocCollection,
	type DocsCollection,
	defineCollections,
	defineConfig,
	defineDocs,
	frontmatterSchema,
	type metaSchema,
} from "fumadocs-mdx/config";
import { z } from "zod";
import sitePages from "./site-pages.json";
import { referenceUrl } from "./src/lib/reference-path";
import { remarkRepoLinks } from "./src/lib/remark-repo-links";
import { remarkStripTitle } from "./src/lib/remark-strip-title";

// Nx and Vite both run from apps/docs, and Fumadocs resolves `dir` against that working directory too.
const REPO_ROOT = path.resolve("../..");

// The pages of docs/ that go on the site, one list shared with scripts/docs-lint.mjs. The plan, the template and the docs
// map stay off; every listed page needs a `title` and `description` in its frontmatter.
const DOCS_PAGES = z.array(z.string()).parse(sitePages);

// The root README, the local infrastructure README, the connectors overview and every package README, read in place and shown
// under Reference. Their title comes from the README's own h1.
const REFERENCE_FILES = [
	"README.md",
	"LOCAL_INFRA/README.md",
	"connectors/README.md",
	...globSync("{apps,connectors,contracts,domains,libs,models,services,tools,ui-libs}/*/README.md", { cwd: REPO_ROOT }),
	...globSync("platforms/*/*/README.md", { cwd: REPO_ROOT }),
].sort();

const pageSchema = frontmatterSchema.extend({ status: z.enum(["draft", "verified"]).optional() });

// Files here are served from the site root.
const PUBLIC_DIR = "apps/docs/public/";
const H1_LINE = /^# (.+)$/m;

const firstHeading = (source: string) => H1_LINE.exec(source)?.[1]?.trim() ?? "Untitled";

const readmeSchema = (source: string) => pageSchema.extend({ title: z.string().default(firstHeading(source)) });

const siteUrl = (repoPath: string) => {
	if (path.posix.dirname(repoPath) === "docs" && DOCS_PAGES.includes(path.posix.basename(repoPath))) {
		return `/docs/${path.posix.basename(repoPath, ".md")}`;
	}
	return REFERENCE_FILES.includes(repoPath) ? referenceUrl(repoPath) : undefined;
};

// Annotated so the declaration emit stays portable (TS2883).
export const docs: DocsCollection<typeof pageSchema, typeof metaSchema> = defineDocs({
	dir: "../../docs",
	docs: { files: DOCS_PAGES, schema: pageSchema },
	meta: { files: ["meta.json"] },
});

export const reference: DocCollection<ReturnType<typeof readmeSchema>> = defineCollections({
	dir: "../..",
	files: REFERENCE_FILES,
	schema: ({ source }) => readmeSchema(source),
	type: "doc",
});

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
