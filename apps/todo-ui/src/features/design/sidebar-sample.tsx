import type { Theme } from "@gentlemans-stack/design-system";
import {
	Avatar,
	AvatarFallback,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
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
	useTheme,
} from "@gentlemans-stack/design-system";
import { ChevronsUpDown, Languages, ListTodo, LogOut, Palette, Shield, User } from "lucide-react";
import { useCallback, useState } from "react";

const THEMES = ["light", "dark", "system"] as const;
const LANGUAGES = ["English", "Deutsch"] as const;

// A static sample of the dashboard shell: icon-collapsible sidebar, profile menu pinned to the bottom.
export const SidebarSample = () => {
	const { setTheme, theme } = useTheme();
	const [language, setLanguage] = useState<string>("English");
	const handleThemeChange = useCallback((value: string) => setTheme(value as Theme), [setTheme]);

	return (
		<SidebarProvider className="min-h-96">
			<Sidebar className="absolute" collapsible="icon">
				<SidebarHeader>
					<SidebarMenu>
						<SidebarMenuItem>
							<SidebarMenuButton size="lg">
								<LogoMark className="size-6" />
								<span className="font-semibold">Gentleman's Stack</span>
							</SidebarMenuButton>
						</SidebarMenuItem>
					</SidebarMenu>
				</SidebarHeader>
				<SidebarContent>
					<SidebarGroup>
						<SidebarGroupLabel>Dashboard</SidebarGroupLabel>
						<SidebarGroupContent>
							<SidebarMenu>
								<SidebarMenuItem>
									<SidebarMenuButton isActive tooltip="Todos">
										<ListTodo />
										<span>Todos</span>
									</SidebarMenuButton>
								</SidebarMenuItem>
								<SidebarMenuItem>
									<SidebarMenuButton tooltip="Admin">
										<Shield />
										<span>Admin</span>
									</SidebarMenuButton>
								</SidebarMenuItem>
							</SidebarMenu>
						</SidebarGroupContent>
					</SidebarGroup>
				</SidebarContent>
				<SidebarFooter>
					<SidebarMenu>
						<SidebarMenuItem>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<SidebarMenuButton size="lg" tooltip="Sanyam Arya">
										<Avatar className="size-8 rounded-lg">
											<AvatarFallback className="rounded-lg">SA</AvatarFallback>
										</Avatar>
										<div className="grid flex-1 text-left text-sm leading-tight">
											<span className="truncate font-medium">Sanyam Arya</span>
											<span className="text-muted-foreground truncate text-xs">sanyam@example.com</span>
										</div>
										<ChevronsUpDown className="ml-auto size-4" />
									</SidebarMenuButton>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" className="min-w-56" side="right" sideOffset={8}>
									<DropdownMenuLabel className="font-normal">
										<span className="block font-medium">Sanyam Arya</span>
										<span className="text-muted-foreground block text-xs">sanyam@example.com</span>
									</DropdownMenuLabel>
									<DropdownMenuSeparator />
									<DropdownMenuItem>
										<User />
										Profile
									</DropdownMenuItem>
									<DropdownMenuSub>
										<DropdownMenuSubTrigger>
											<Languages />
											Language
										</DropdownMenuSubTrigger>
										<DropdownMenuSubContent>
											<DropdownMenuRadioGroup onValueChange={setLanguage} value={language}>
												{LANGUAGES.map((name) => (
													<DropdownMenuRadioItem key={name} value={name}>
														{name}
													</DropdownMenuRadioItem>
												))}
											</DropdownMenuRadioGroup>
										</DropdownMenuSubContent>
									</DropdownMenuSub>
									<DropdownMenuSub>
										<DropdownMenuSubTrigger>
											<Palette />
											Theme
										</DropdownMenuSubTrigger>
										<DropdownMenuSubContent>
											<DropdownMenuRadioGroup onValueChange={handleThemeChange} value={theme}>
												{THEMES.map((name) => (
													<DropdownMenuRadioItem className="capitalize" key={name} value={name}>
														{name}
													</DropdownMenuRadioItem>
												))}
											</DropdownMenuRadioGroup>
										</DropdownMenuSubContent>
									</DropdownMenuSub>
									<DropdownMenuSeparator />
									<DropdownMenuItem>
										<LogOut />
										Sign out
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</SidebarMenuItem>
					</SidebarMenu>
				</SidebarFooter>
			</Sidebar>
			<SidebarInset>
				<header className="flex items-center gap-2 border-b p-2">
					<SidebarTrigger />
					<span className="text-muted-foreground text-sm">Collapse to icons; the profile menu holds language and theme</span>
				</header>
			</SidebarInset>
		</SidebarProvider>
	);
};
