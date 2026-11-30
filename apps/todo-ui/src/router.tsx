import { createLocalizedRouter } from "@gentlemans-stack/design-system";
import { QueryClient } from "@tanstack/react-query";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
	// Only finished queries cross from the server render to the browser. A query still pending, or failed because the server
	// has no session cookie, would be serialized with its error, which holds a symbol Seroval cannot encode; the browser
	// fetches those itself.
	const queryClient = new QueryClient({
		defaultOptions: { dehydrate: { shouldDehydrateQuery: (query) => query.state.status === "success" } },
	});

	const router = createLocalizedRouter({
		context: { queryClient },
		defaultPreload: "intent",
		deLocalizeUrl,
		localizeUrl,
		routeTree,
		scrollRestoration: true,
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
