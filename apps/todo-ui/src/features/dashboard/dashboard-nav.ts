import type { AnyRoute } from "@tanstack/react-router";
import { useRouteContext, useRouter, useRouterState } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";

type DashboardNav = {
	icon: LucideIcon;
	/** A message function, so the label follows the active locale. */
	label: () => string;
	order: number;
	/** Show the entry only to these roles. Leave unset to show it to everyone signed in. UX only: the server enforces access. */
	roles?: string[];
};

declare module "@tanstack/react-router" {
	// biome-ignore lint/style/useConsistentTypeDefinitions: declaration merging requires an interface
	interface StaticDataRouteOption {
		/** Put a route under `/dashboard` and set this to show it in the sidebar. A new page is one route file. */
		nav?: DashboardNav;
		/** The page name shown in the header breadcrumb. A message function, so it follows the active locale. */
		title?: () => string;
	}
}

const DASHBOARD_PREFIX = "/dashboard/";

export const useDashboardNav = () => {
	const router = useRouter();
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const { user } = useRouteContext({ from: "/dashboard" });

	return (Object.values(router.routesByPath) as AnyRoute[])
		.filter((route) => route.fullPath.startsWith(DASHBOARD_PREFIX) && route.options.staticData?.nav)
		.map((route) => ({
			active: pathname.startsWith(route.fullPath),
			nav: route.options.staticData?.nav as DashboardNav,
			to: route.fullPath,
		}))
		.filter(({ nav }) => !nav.roles || nav.roles.includes(user.role))
		.sort((a, b) => a.nav.order - b.nav.order);
};
