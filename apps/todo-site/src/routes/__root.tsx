/// <reference types="vite/client" />
import "@gentlemans-stack/design-system/styles.css";
import { createThemeInitScript, ThemeProvider } from "@gentlemans-stack/design-system";
import { createRootRoute, HeadContent, Scripts, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { m } from "../paraglide/messages.js";
import { getLocale } from "../paraglide/runtime.js";

// A share card needs an absolute address, so there is none until the site knows its own.
const SITE_URL = import.meta.env.VITE_SITE_URL?.replace(/\/+$/u, "");

const THEME_STORAGE_KEY = "todo-site-theme";
const THEME_INIT_SCRIPT = createThemeInitScript(THEME_STORAGE_KEY);

// The document is the shell, not the root route's component: an error screen replaces the component, and it still needs
// `<html>`, the styles and the scripts.
const RootDocument = ({ children }: { children: ReactNode }) => {
	// The host serves the prerendered 404 page at any unknown address, where React could not take it over. It is all text
	// and one link, so it runs without the app's scripts.
	const isStaticOnly = useLocation({ select: (location) => location.pathname === "/404" });
	return (
		<html lang={getLocale()} suppressHydrationWarning>
			<head>
				<HeadContent />
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
				<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
			</head>
			<body>
				<ThemeProvider storageKey={THEME_STORAGE_KEY}>{children}</ThemeProvider>
				{isStaticOnly ? null : <Scripts />}
			</body>
		</html>
	);
};

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ content: "width=device-width, initial-scale=1", name: "viewport" },
			{ content: m.home_description(), name: "description" },
			{ title: m.app_name() },
			...(SITE_URL ? [{ content: `${SITE_URL}/og-default.png`, property: "og:image" }] : []),
		],
		links: [
			{ href: "/favicon.svg", rel: "icon", type: "image/svg+xml" },
			{ href: "/favicon.ico", rel: "icon", sizes: "48x48" },
			{ href: "/apple-touch-icon.png", rel: "apple-touch-icon" },
		],
	}),
	shellComponent: RootDocument,
});
