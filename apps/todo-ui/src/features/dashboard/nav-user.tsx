import {
	Avatar,
	AvatarFallback,
	AvatarImage,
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
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	type Theme,
	useSidebar,
	useTheme,
} from "@gentlemans-stack/design-system";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronsUpDown, Languages, LogOut, Palette, Settings2, User } from "lucide-react";
import { useCallback, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { m } from "../../paraglide/messages.js";
import { getLocale, type Locale, locales, setLocale } from "../../paraglide/runtime.js";
import { CreateWorkspaceDialog } from "../workspaces/create-workspace-dialog";
import { WorkspaceMenuItems } from "../workspaces/workspace-menu-items";

// Each language is named in itself, so it stays readable whichever language is active.
const LANGUAGE_NAMES: Record<Locale, string> = { de: "Deutsch", en: "English" };

const WHITESPACE = /\s+/;

const initialsOf = (name: string) =>
	name
		.split(WHITESPACE)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("");

export const NavUser = () => {
	const { data } = authClient.useSession();
	const navigate = useNavigate();
	const { isMobile } = useSidebar();
	const { setTheme, theme } = useTheme();
	const [createOpen, setCreateOpen] = useState(false);
	const openCreate = useCallback(() => setCreateOpen(true), []);
	const handleSignOut = useCallback(async () => {
		await authClient.signOut();
		await navigate({ to: "/" });
	}, [navigate]);
	const handleLocale = useCallback((value: string) => setLocale(value as Locale), []);
	const handleTheme = useCallback((value: string) => setTheme(value as Theme), [setTheme]);

	if (!data) {
		return null;
	}
	const { email, image, name } = data.user;

	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<SidebarMenuButton aria-label={m.menu_open_profile()} size="lg" tooltip={name}>
							<Avatar className="size-8 rounded-lg">
								{image ? <AvatarImage alt="" src={image} /> : null}
								<AvatarFallback className="rounded-lg">{initialsOf(name)}</AvatarFallback>
							</Avatar>
							<div className="grid flex-1 text-left text-sm leading-tight">
								<span className="truncate font-medium">{name}</span>
								<span className="truncate text-muted-foreground text-xs">{email}</span>
							</div>
							<ChevronsUpDown className="ml-auto size-4" />
						</SidebarMenuButton>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-56" side={isMobile ? "bottom" : "right"} sideOffset={8}>
						<DropdownMenuLabel className="font-normal">
							<span className="block truncate font-medium">{name}</span>
							<span className="block truncate text-muted-foreground text-xs">{email}</span>
						</DropdownMenuLabel>
						<DropdownMenuSeparator />
						<DropdownMenuItem asChild>
							<Link to="/dashboard/account">
								<User />
								{m.menu_profile()}
							</Link>
						</DropdownMenuItem>
						<WorkspaceMenuItems onCreate={openCreate} />
						<DropdownMenuItem asChild>
							<Link to="/dashboard/workspace">
								<Settings2 />
								{m.menu_workspace_management()}
							</Link>
						</DropdownMenuItem>
						<DropdownMenuSub>
							<DropdownMenuSubTrigger>
								<Languages />
								{m.menu_language()}
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent>
								<DropdownMenuRadioGroup onValueChange={handleLocale} value={getLocale()}>
									{locales.map((locale) => (
										<DropdownMenuRadioItem key={locale} value={locale}>
											{LANGUAGE_NAMES[locale]}
										</DropdownMenuRadioItem>
									))}
								</DropdownMenuRadioGroup>
							</DropdownMenuSubContent>
						</DropdownMenuSub>
						<DropdownMenuSub>
							<DropdownMenuSubTrigger>
								<Palette />
								{m.menu_theme()}
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent>
								<DropdownMenuRadioGroup onValueChange={handleTheme} value={theme}>
									<DropdownMenuRadioItem value="light">{m.menu_theme_light()}</DropdownMenuRadioItem>
									<DropdownMenuRadioItem value="dark">{m.menu_theme_dark()}</DropdownMenuRadioItem>
									<DropdownMenuRadioItem value="system">{m.menu_theme_system()}</DropdownMenuRadioItem>
								</DropdownMenuRadioGroup>
							</DropdownMenuSubContent>
						</DropdownMenuSub>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={handleSignOut}>
							<LogOut />
							{m.session_sign_out()}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</SidebarMenuItem>
			<CreateWorkspaceDialog onOpenChange={setCreateOpen} open={createOpen} />
		</SidebarMenu>
	);
};
