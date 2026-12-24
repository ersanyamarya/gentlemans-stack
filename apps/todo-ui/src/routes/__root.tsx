/// <reference types="vite/client" />
import "@gentlemans-stack/design-system/styles.css";
import { createThemeInitScript, ThemeProvider, Toaster } from "@gentlemans-stack/design-system";
import { ERROR_QUEUE_SCRIPT } from "@gentlemans-stack/observability/web-errors";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, HeadContent, Scripts, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { originOf, securityHeaders } from "../lib/csp";
import { startBrowserObservability } from "../lib/observability";
import { getLocale } from "../paraglide/runtime.js";

const THEME_STORAGE_KEY = "todo-ui-theme";
const THEME_INIT_SCRIPT = createThemeInitScript(THEME_STORAGE_KEY);

// The Content-Security-Policy forbids eval. Zod probes for it with `Function("")` and compiles validators with
// `new Function`, and the browser reports both as violations even though Zod falls back. Zod reads its settings from
// this global when it first creates a schema, which happens while the app's modules load, so a module cannot set it
// in time: this inline script runs first.
const ZOD_NO_EVAL_SCRIPT = "globalThis.__zod_globalConfig=Object.assign(globalThis.__zod_globalConfig||{},{jitless:true})";

// Browser requests go to the two API origins and, when set, the Collector. The URLs are the build-time values the app reads.
const CONNECT_ORIGINS = [
	...originOf(import.meta.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001"),
	...originOf(import.meta.env.VITE_TODO_SERVICE_URL ?? "http://localhost:33002"),
	...originOf(import.meta.env.VITE_OTEL_COLLECTOR_URL ?? (import.meta.env.DEV ? "http://localhost:4318" : undefined)),
];

type RouterContext = {
	queryClient: QueryClient;
};

// The document is the shell, not the root route's component: an error screen replaces the component, and it still needs
// `<html>`, the styles and the scripts.
const RootDocument = ({ children }: { children: ReactNode }) => {
	const nonce = useRouter().options.ssr?.nonce;
	useEffect(() => {
		startBrowserObservability().catch(() => undefined);
	}, []);
	return (
		<html lang={getLocale()} suppressHydrationWarning>
			<head>
				{/* First, so an error thrown before any module runs is kept until OpenTelemetry loads. */}
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
				<script dangerouslySetInnerHTML={{ __html: ERROR_QUEUE_SCRIPT }} nonce={nonce} />
				<HeadContent />
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
				<script dangerouslySetInnerHTML={{ __html: ZOD_NO_EVAL_SCRIPT }} nonce={nonce} />
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed first-party script constant, never user input */}
				<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} nonce={nonce} />
			</head>
			<body>
				<ThemeProvider storageKey={THEME_STORAGE_KEY}>
					{children}
					<Toaster />
				</ThemeProvider>
				<Scripts />
			</body>
		</html>
	);
};

export const Route = createRootRouteWithContext<RouterContext>()({
	// Without a nonce (a client render, a unit test) no policy is sent.
	headers: ({ ssr }) =>
		ssr?.nonce ? securityHeaders({ connectOrigins: CONNECT_ORIGINS, dev: import.meta.env.DEV, nonce: ssr.nonce }) : undefined,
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
	shellComponent: RootDocument,
});
