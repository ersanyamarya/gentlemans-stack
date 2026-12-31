import { LogoMark } from "@gentlemans-stack/design-system";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { staticFunctionMiddleware } from "@tanstack/start-static-server-functions";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { use } from "react";
import { DraftNotice, docsMdxComponents } from "../../components/status-heading";
import { docsClient, referenceClient } from "../../lib/collections";
import { pageHead, SITE_NAME, STORYBOOK_URL } from "../../lib/seo";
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
			// the file path inside its collection, which the client collection is keyed by
			path: page.data.info.path,
			status: page.data.status,
			title: page.data.title,
		};
	});

type PageInfo = {
	collection: "docs" | "reference";
	description?: string;
	path: string;
	status?: "draft" | "verified";
	title: string;
};

const clients = {
	docs: (path: string) => docsClient.getPage(path),
	reference: (path: string) => referenceClient.get(path),
};

// The content suspends until it loads; the route loader preloads it, so it is ready on first render.
const PageContent = ({ collection, description, path, status, title }: PageInfo) => {
	const page = clients[collection](path);
	if (!page) {
		throw notFound();
	}
	const { toc } = use(page.load());
	const Mdx = page.body;
	return (
		<DocsPage toc={toc}>
			<DocsTitle>{title}</DocsTitle>
			<DocsDescription>{description}</DocsDescription>
			<DocsBody>
				{status === "draft" ? <DraftNotice /> : null}
				<Mdx components={docsMdxComponents} />
			</DocsBody>
		</DocsPage>
	);
};

const NAV_TITLE = (
	<span className="flex items-center gap-2 font-semibold">
		<LogoMark className="size-6" />
		Gentleman's Stack
	</span>
);

const SITE_LINKS = [
	{ external: true, text: "Storybook", url: STORYBOOK_URL },
	{ text: "Privacy", url: "/privacy" },
];

const DocsRoutePage = () => {
	const { pageTree, ...info } = useFumadocsLoader(Route.useLoaderData());
	return (
		<DocsLayout links={SITE_LINKS} nav={{ title: NAV_TITLE }} tree={pageTree}>
			<PageContent {...info} />
		</DocsLayout>
	);
};

// `loader` stays above `head`: TypeScript infers `loaderData` in `head` only from an earlier property.
export const Route = createFileRoute("/docs/$")({
	component: DocsRoutePage,
	loader: async ({ params }) => {
		const data = await serverLoader({ data: params._splat?.split("/") ?? [] });
		await clients[data.collection](data.path)?.preload();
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
