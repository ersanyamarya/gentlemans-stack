/// <reference types="vite/client" />
import "../styles/app.css";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import { NotFound } from "../components/not-found";
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME } from "../lib/seo";

// The search index is a static file next to the pages, so it lives under the base path too.
const SEARCH_OPTIONS = { options: { api: `${import.meta.env.BASE_URL}api/search.json`, type: "static" as const } };

// Microsoft Clarity project ID, read at build time from VITE_CLARITY_ID. Unset means no tag is rendered.
const CLARITY_ID = import.meta.env.VITE_CLARITY_ID?.trim() ?? "";
const CLARITY_ID_PATTERN = /^[a-z0-9]{6,20}$/u;
const clarityScript = (id: string) =>
	`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${id}");`;

const ClarityTag = () =>
	CLARITY_ID_PATTERN.test(CLARITY_ID) ? (
		// biome-ignore lint/security/noDangerouslySetInnerHtml: fixed Clarity snippet; the ID is checked against a strict pattern above
		<script dangerouslySetInnerHTML={{ __html: clarityScript(CLARITY_ID) }} />
	) : null;

// RootProvider owns the theme (it toggles the `.dark` class), so the design system's ThemeProvider is not mounted.
const RootComponent = () => (
	<html lang="en" suppressHydrationWarning>
		<head>
			{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
			<script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
			<HeadContent />
			<ClarityTag />
		</head>
		<body className="flex min-h-screen flex-col">
			<RootProvider search={SEARCH_OPTIONS}>
				<Outlet />
			</RootProvider>
			<Scripts />
		</body>
	</html>
);

export const Route = createRootRoute({
	component: RootComponent,
	head: () => ({
		links: [
			{ href: `${import.meta.env.BASE_URL}favicon.svg`, rel: "icon", type: "image/svg+xml" },
			{ href: `${import.meta.env.BASE_URL}favicon.ico`, rel: "icon", sizes: "48x48" },
			{ href: `${import.meta.env.BASE_URL}apple-touch-icon.png`, rel: "apple-touch-icon" },
		],
		meta: [
			{ charSet: "utf-8" },
			{ content: "width=device-width, initial-scale=1", name: "viewport" },
			{ content: SITE_DESCRIPTION, name: "description" },
			{ content: AUTHOR.name, name: "author" },
			{ title: SITE_NAME },
		],
	}),
	notFoundComponent: NotFound,
});
