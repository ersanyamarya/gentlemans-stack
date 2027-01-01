import { createLocalizedRouter } from "@gentlemans-stack/design-system";
import { ErrorScreen } from "./features/errors/error-screen";
import { NotFoundScreen } from "./features/errors/not-found-screen";
import { deLocalizeUrl, localizeUrl } from "./paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

export const getRouter = () =>
	createLocalizedRouter({
		defaultErrorComponent: ErrorScreen,
		defaultNotFoundComponent: NotFoundScreen,
		defaultPreload: "intent",
		deLocalizeUrl,
		localizeUrl,
		routeTree,
		scrollRestoration: true,
	});

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
