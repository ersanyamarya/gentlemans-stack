import {
	LogoMark,
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarTrigger,
} from "@gentlemans-stack/design-system";
import { createFileRoute, Link, Outlet, redirect, useMatches } from "@tanstack/react-router";
import { useDashboardNav } from "../features/dashboard/dashboard-nav";
import { ImpersonationBanner } from "../features/dashboard/impersonation-banner";
import { NavUser } from "../features/dashboard/nav-user";
import { ActiveWorkspaceProvider } from "../features/workspaces/active-workspace";
import { PendingInvitations } from "../features/workspaces/pending-invitations";
import { SidebarWorkspaceSwitcher } from "../features/workspaces/sidebar-workspace-switcher";
import { getSession } from "../lib/session";
import { m } from "../paraglide/messages.js";

const DashboardSidebar = () => {
	const items = useDashboardNav();

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader>
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton asChild size="lg">
							<Link to="/">
								<LogoMark className="size-6" />
								<span className="font-semibold group-data-[collapsible=icon]:hidden">{m.app_name()}</span>
							</Link>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
				<SidebarWorkspaceSwitcher />
			</SidebarHeader>
			<SidebarContent>
				<SidebarGroup>
					<SidebarGroupLabel>{m.dashboard_title()}</SidebarGroupLabel>
					<SidebarGroupContent>
						<SidebarMenu>
							{items.map(({ active, nav, to }) => (
								<SidebarMenuItem key={to}>
									<SidebarMenuButton asChild isActive={active} tooltip={nav.label()}>
										<Link to={to}>
											<nav.icon />
											<span>{nav.label()}</span>
										</Link>
									</SidebarMenuButton>
								</SidebarMenuItem>
							))}
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>
			</SidebarContent>
			<SidebarFooter>
				<NavUser />
			</SidebarFooter>
		</Sidebar>
	);
};

const Breadcrumb = () => {
	const title = useMatches({ select: (matches) => [...matches].reverse()[0]?.staticData.title?.() });

	return (
		<span className="text-muted-foreground text-sm">
			{m.dashboard_title()}
			{title ? (
				<>
					{" / "}
					<span className="text-foreground font-medium">{title}</span>
				</>
			) : null}
		</span>
	);
};

const DashboardLayout = () => (
	<ActiveWorkspaceProvider>
		<SidebarProvider>
			<DashboardSidebar />
			<SidebarInset>
				<ImpersonationBanner />
				<header className="flex items-center gap-2 border-b p-3">
					<SidebarTrigger />
					<Breadcrumb />
				</header>
				<main className="flex w-full flex-col gap-5 px-4 py-6 md:px-12 md:py-10">
					<PendingInvitations />
					<Outlet />
				</main>
			</SidebarInset>
		</SidebarProvider>
	</ActiveWorkspaceProvider>
);

// The guard runs for this layout and every sub-route, on SSR and on client navigation. It is UX only: IAM checks the
// session on every real request. The router rewrite localizes the redirect, so `/de/dashboard` lands on `/de/login`.
export const Route = createFileRoute("/dashboard")({
	beforeLoad: async ({ location }) => {
		const session = await getSession();
		if (!session) {
			// Not `location.href`: a fragment holds a token, and in the query it would reach the server's log.
			throw redirect({
				hash: location.hash,
				search: { redirect: `${location.pathname}${location.searchStr}` },
				to: "/login",
			});
		}
		return { user: session.user };
	},
	component: DashboardLayout,
});
