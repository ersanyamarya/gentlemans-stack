import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => createRouter({ defaultPreload: "intent", routeTree, scrollRestoration: true });

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
