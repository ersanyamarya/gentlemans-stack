import { LogoMark } from "@gentlemans-stack/design-system";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { staticFunctionMiddleware } from "@tanstack/start-static-server-functions";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import browserCollections from "../../../.source/browser";
import { DraftNotice, docsMdxComponents } from "../../components/status-heading";
import { pageHead, SITE_NAME } from "../../lib/seo";
import { source } from "../../lib/source";

// Prerendering writes each result to a static JSON file, which the client fetches on navigation instead of a server.
const serverLoader = createServerFn({ method: "GET" })
	.validator((slugs: string[]) => slugs)
	.middleware([staticFunctionMiddleware])
	.handler(async ({ data: slugs }) => {
		const page = source.getPage(slugs);
		if (!page) {
			throw notFound();
		}
		return {
			collection: page.path.startsWith("reference/") ? ("reference" as const) : ("docs" as const),
			description: page.data.description,
			pageTree: await source.serializePageTree(source.getPageTree()),
			// the file path inside its collection, which the browser collection is keyed by
			path: page.data.info.path,
			title: page.data.title,
		};
	});

type LoadedPage = Parameters<Parameters<typeof browserCollections.docs.createClientLoader>[0]["component"]>[0];

const PageContent = ({ default: Mdx, frontmatter, toc }: LoadedPage) => (
	<DocsPage toc={toc}>
		<DocsTitle>{frontmatter.title}</DocsTitle>
		<DocsDescription>{frontmatter.description}</DocsDescription>
		<DocsBody>
			{frontmatter.status === "draft" ? <DraftNotice /> : null}
			<Mdx components={docsMdxComponents} />
		</DocsBody>
	</DocsPage>
);

const clientLoaders = {
	docs: browserCollections.docs.createClientLoader({ component: PageContent, id: "docs" }),
	reference: browserCollections.reference.createClientLoader({ component: PageContent, id: "reference" }),
};

const NAV_TITLE = (
	<span className="flex items-center gap-2 font-semibold">
		<LogoMark className="size-6" />
		Gentleman's Stack
	</span>
);

const DocsRoutePage = () => {
	const { collection, pageTree, path } = useFumadocsLoader(Route.useLoaderData());
	return (
		<DocsLayout nav={{ title: NAV_TITLE }} tree={pageTree}>
			{clientLoaders[collection].useContent(path)}
		</DocsLayout>
	);
};

// `loader` stays above `head`: TypeScript infers `loaderData` in `head` only from an earlier property.
export const Route = createFileRoute("/docs/$")({
	component: DocsRoutePage,
	loader: async ({ params }) => {
		const data = await serverLoader({ data: params._splat?.split("/") ?? [] });
		await clientLoaders[data.collection].preload(data.path);
		return data;
	},
	head: ({ loaderData, params }) =>
		loaderData
			? pageHead({
					description: loaderData.description ?? "",
					path: `/docs/${params._splat ?? ""}`,
					title: `${loaderData.title} | ${SITE_NAME}`,
				})
			: {},
});
