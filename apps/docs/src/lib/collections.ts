import { metaSchema, pageSchema } from "fumadocs-core/source/schema";
import { defineCollections, defineDocs } from "fumadocs-mdx/macro";
import { z } from "zod";
import { referenceTitle } from "./reference-title";

// The Fumadocs macros read `dir` and `files` statically, so the page list is written out here. It must equal site-pages.json,
// the list `scripts/checks/docs-lint.mjs` checks; `collections.spec.ts` fails when the two differ.
const docsSchema = pageSchema.extend({ status: z.enum(["draft", "verified"]).optional() });

export const docs = defineDocs({
	dir: "../../docs",
	docs: {
		files: [
			"overview.md",
			"choosing-a-product.md",
			"using-the-packages.md",
			"upgrading.md",
			"architecture.md",
			"layers.md",
			"request-lifecycle.md",
			"identity.md",
			"errors.md",
			"observability.md",
			"tokens.md",
			"forms.md",
			"platforms.md",
			"sync-engine.md",
			"git-hooks.md",
			"ci-cd.md",
			"adding-an-endpoint.md",
			"adding-a-mobile-app.md",
			"generators.md",
			"scripts.md",
			"deploy-fly.md",
			"flutter-targets.md",
			"brand.md",
			"capture.md",
			"principles.md",
			"code-design.md",
			"correctness.md",
			"anti-patterns.md",
			"stack.md",
			"stack-backend.md",
			"stack-frontend.md",
			"stack-operations.md",
			"stack-tooling.md",
			"backlog.md",
			"learnings.md",
		],
		schema: docsSchema,
	},
	meta: { files: ["meta.json"], schema: metaSchema },
});

// The root README, the local infrastructure README, the connectors overview and every package README, read in place and shown
// under Reference. The patterns match `REFERENCE_FILES` in source.config.ts.
export const reference = defineCollections({
	dir: "../..",
	files: [
		"README.md",
		"LOCAL_INFRA/README.md",
		"connectors/README.md",
		"{apps,connectors,contracts,domains,libs,models,services,tools,ui-libs}/*/README.md",
		"platforms/*/*/README.md",
	],
	schema: ({ path }) => docsSchema.extend({ title: z.string().default(referenceTitle(path)) }),
	type: "doc",
});

export const docsClient = docs.client();
export const referenceClient = reference.client();
