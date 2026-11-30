/// <reference types="vite/client" />
import "@gentlemans-stack/design-system/styles.css";
import { createThemeInitScript, ThemeProvider, Toaster } from "@gentlemans-stack/design-system";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { useEffect } from "react";
import { startBrowserObservability } from "../lib/observability";
import { getLocale } from "../paraglide/runtime.js";

const THEME_STORAGE_KEY = "todo-ui-theme";
const THEME_INIT_SCRIPT = createThemeInitScript(THEME_STORAGE_KEY);

type RouterContext = {
	queryClient: QueryClient;
};

const RootComponent = () => {
	useEffect(() => {
		startBrowserObservability().catch(() => undefined);
	}, []);
	return (
		<html lang={getLocale()} suppressHydrationWarning>
			<head>
				<HeadContent />
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
				<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
			</head>
			<body>
				<ThemeProvider storageKey={THEME_STORAGE_KEY}>
					<Outlet />
					<Toaster />
				</ThemeProvider>
				<Scripts />
			</body>
		</html>
	);
};

export const Route = createRootRouteWithContext<RouterContext>()({
	component: RootComponent,
	head: () => ({
		links: [
			{ href: "/favicon.svg", rel: "icon", type: "image/svg+xml" },
			{ href: "/favicon.ico", rel: "icon", sizes: "48x48" },
			{ href: "/apple-touch-icon.png", rel: "apple-touch-icon" },
		],
		meta: [
			{ charSet: "utf-8" },
			{ content: "width=device-width, initial-scale=1", name: "viewport" },
			{ content: "A todo list demonstrating the boilerplate's contract-domain-service-ui wiring.", name: "description" },
			{ title: "Todo" },
		],
	}),
});
