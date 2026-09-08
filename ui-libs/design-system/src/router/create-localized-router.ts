import type { AnyRoute, RouterConstructorOptions, RouterHistory, TrailingSlashOption } from "@tanstack/react-router";
import { createRouter } from "@tanstack/react-router";

export type LocalizeUrlFns = {
	/** Strips any locale prefix from a URL before route matching, from the app's generated Paraglide runtime. */
	deLocalizeUrl: (url: URL) => URL;
	/** Adds the current locale's prefix back onto a URL when generating hrefs, from the app's generated Paraglide runtime. */
	localizeUrl: (url: URL) => URL;
};

/**
 * Wires a TanStack Router instance to a Paraglide-localized URL strategy: the router strips the locale
 * prefix before matching routes and adds it back when generating `<Link to>` hrefs, so route paths stay
 * locale-agnostic everywhere else. Every option `createRouter` accepts still works — this only fills in
 * `rewrite`.
 */
export function createLocalizedRouter<
	TRouteTree extends AnyRoute,
	TTrailingSlashOption extends TrailingSlashOption = "never",
	TDefaultStructuralSharingOption extends boolean = false,
	TRouterHistory extends RouterHistory = RouterHistory,
	TDehydrated extends Record<string, unknown> = Record<string, unknown>,
>(
	options: Omit<
		RouterConstructorOptions<TRouteTree, TTrailingSlashOption, TDefaultStructuralSharingOption, TRouterHistory, TDehydrated>,
		"rewrite"
	> &
		LocalizeUrlFns
) {
	const { deLocalizeUrl, localizeUrl, ...routerOptions } = options;
	const constructorOptions = {
		...routerOptions,
		rewrite: {
			input: ({ url }: { url: URL }) => deLocalizeUrl(url),
			output: ({ url }: { url: URL }) => localizeUrl(url),
		},
	} as RouterConstructorOptions<TRouteTree, TTrailingSlashOption, TDefaultStructuralSharingOption, TRouterHistory, TDehydrated>;
	return createRouter<TRouteTree, TTrailingSlashOption, TDefaultStructuralSharingOption, TRouterHistory, TDehydrated>(
		constructorOptions
	);
}
