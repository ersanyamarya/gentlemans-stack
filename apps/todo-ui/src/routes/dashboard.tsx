import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarTrigger,
	ThemeToggle,
} from "@gentlemans-stack/design-system";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useDashboardNav } from "../features/dashboard/dashboard-nav";
import { LocaleSwitcher } from "../features/dashboard/locale-switcher";
import { SessionMenu } from "../features/dashboard/session-menu";
import { m } from "../paraglide/messages.js";

const DashboardSidebar = () => {
	const items = useDashboardNav();

	return (
		<Sidebar>
			<SidebarContent>
				<SidebarGroup>
					<SidebarGroupLabel>{m.dashboard_title()}</SidebarGroupLabel>
					<SidebarGroupContent>
						<SidebarMenu>
							{items.map(({ active, nav, to }) => (
								<SidebarMenuItem key={to}>
									<SidebarMenuButton asChild isActive={active}>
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
				<LocaleSwitcher />
			</SidebarFooter>
		</Sidebar>
	);
};

export const DashboardLayout = () => (
	<SidebarProvider>
		<DashboardSidebar />
		<SidebarInset>
			<header className="flex items-center justify-between gap-2 border-b p-3">
				<SidebarTrigger />
				<div className="flex items-center gap-3">
					<SessionMenu />
					<ThemeToggle />
				</div>
			</header>
			<main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
				<Outlet />
			</main>
		</SidebarInset>
	</SidebarProvider>
);

export const Route = createFileRoute("/dashboard")({ component: DashboardLayout });
