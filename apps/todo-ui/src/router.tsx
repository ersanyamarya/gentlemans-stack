import { createLocalizedRouter } from "@gentlemans-stack/design-system";
import { reportBrowserError } from "@gentlemans-stack/observability/web-errors";
import { QueryClient } from "@tanstack/react-query";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { ErrorScreen } from "./features/errors/error-screen";
import { NotFoundScreen } from "./features/errors/not-found-screen";
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

// A fresh nonce per request, made on the server only. The router puts it on its inline scripts and styles, and the root
// route's `headers` puts the same value in the Content-Security-Policy.
const NONCE_BYTES = 16;
const getSsrOptions = createIsomorphicFn().server(() => {
	const bytes = new Uint8Array(NONCE_BYTES);
	crypto.getRandomValues(bytes);
	return { nonce: Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("") };
});

export const getRouter = () => {
	// Only finished queries cross from the server render to the browser. A query still pending, or failed because the server
	// has no session cookie, would be serialized with its error, which holds a symbol Seroval cannot encode; the browser
	// fetches those itself.
	const queryClient = new QueryClient({
		defaultOptions: { dehydrate: { shouldDehydrateQuery: (query) => query.state.status === "success" } },
	});

	const router = createLocalizedRouter({
		context: { queryClient },
		// Both or neither: the router calls `defaultOnCatch` only where there is an error component.
		defaultErrorComponent: ErrorScreen,
		defaultNotFoundComponent: NotFoundScreen,
		defaultOnCatch: (error) => reportBrowserError(error, { kind: "render" }),
		defaultPreload: "intent",
		deLocalizeUrl,
		localizeUrl,
		routeTree,
		scrollRestoration: true,
		ssr: getSsrOptions(),
	});

	setupRouterSsrQueryIntegration({ queryClient, router });
	return router;
};

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
