/// <reference types="vite/client" />
import "../styles/app.css";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import { CookieConsent } from "../components/cookie-consent";
import { NotFound } from "../components/not-found";
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME } from "../lib/seo";

// The search index is a static file next to the pages, so it lives under the base path too.
const SEARCH_OPTIONS = { options: { api: `${import.meta.env.BASE_URL}api/search.json`, type: "static" as const } };

// RootProvider owns the theme (it toggles the `.dark` class), so the design system's ThemeProvider is not mounted.
const RootComponent = () => (
	<html lang="en" suppressHydrationWarning>
		<head>
			{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
			<script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
			<HeadContent />
		</head>
		<body className="flex min-h-screen flex-col">
			<RootProvider search={SEARCH_OPTIONS}>
				<Outlet />
				<CookieConsent />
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
