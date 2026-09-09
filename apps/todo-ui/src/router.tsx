import { createLocalizedRouter } from "@gentlemans-stack/design-system";
import { QueryClient } from "@tanstack/react-query";
import { routerWithQueryClient } from "@tanstack/react-router-with-query";
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
	const queryClient = new QueryClient();

	const router = createLocalizedRouter({
		context: { queryClient },
		defaultPreload: "intent",
		deLocalizeUrl,
		localizeUrl,
		routeTree,
		scrollRestoration: true,
	});

	return routerWithQueryClient(router, queryClient);
};

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
