import type { Meta, StoryObj } from "@storybook/react-vite";
import { HomeIcon, ShieldIcon } from "lucide-react";
import {
	Sidebar,
	SidebarContent,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarTrigger,
} from "./sidebar";

const meta = { component: Sidebar, parameters: { layout: "fullscreen" }, title: "Display/Sidebar" } satisfies Meta<typeof Sidebar>;

export default meta;

export const Collapsible: StoryObj<typeof meta> = {
	render: () => (
		<SidebarProvider className="h-[28rem] min-h-0">
			<Sidebar className="absolute" collapsible="icon">
				<SidebarContent>
					<SidebarGroup>
						<SidebarGroupLabel>Dashboard</SidebarGroupLabel>
						<SidebarMenu>
							<SidebarMenuItem>
								<SidebarMenuButton isActive tooltip="Todos">
									<HomeIcon />
									<span>Todos</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
							<SidebarMenuItem>
								<SidebarMenuButton tooltip="Admin">
									<ShieldIcon />
									<span>Admin</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						</SidebarMenu>
					</SidebarGroup>
				</SidebarContent>
			</Sidebar>
			<SidebarInset>
				<header className="flex h-12 items-center gap-2 border-b px-3">
					<SidebarTrigger />
					<span className="text-sm">Page</span>
				</header>
			</SidebarInset>
		</SidebarProvider>
	),
};
