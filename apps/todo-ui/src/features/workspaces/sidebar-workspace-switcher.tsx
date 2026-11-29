import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from "@gentlemans-stack/design-system";
import { Building2, ChevronsUpDown, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { m } from "../../paraglide/messages.js";
import { roleLabel } from "../workspace-settings/role-label";
import { useWorkspaceAccess } from "../workspace-settings/use-workspace-access";
import { useActiveWorkspace } from "./active-workspace";
import { CreateWorkspaceDialog } from "./create-workspace-dialog";

/** The workspace switcher at the top of the sidebar: the active workspace, a list to switch, and a way to create one. */
export const SidebarWorkspaceSwitcher = () => {
	const { isMobile } = useSidebar();
	const { setActiveId, workspaces } = useActiveWorkspace();
	const { active, role } = useWorkspaceAccess();
	const [createOpen, setCreateOpen] = useState(false);
	const openCreate = useCallback(() => setCreateOpen(true), []);
	const name = active?.name ?? m.workspace_switch_none();

	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<SidebarMenuButton aria-label={m.workspace_switch_label()} size="lg" tooltip={name}>
							<Building2 />
							<div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
								<span className="truncate font-medium text-sm">{name}</span>
								{role ? <span className="truncate text-muted-foreground text-xs">{roleLabel(role)}</span> : null}
							</div>
							<ChevronsUpDown className="ml-auto group-data-[collapsible=icon]:hidden" />
						</SidebarMenuButton>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="min-w-56" side={isMobile ? "bottom" : "right"}>
						<DropdownMenuLabel className="text-muted-foreground text-xs">{m.workspace_switch_label()}</DropdownMenuLabel>
						{workspaces.length > 0 ? (
							<>
								<DropdownMenuRadioGroup onValueChange={setActiveId} value={active?.id}>
									{workspaces.map((workspace) => (
										<DropdownMenuRadioItem key={workspace.id} value={workspace.id}>
											{workspace.name}
										</DropdownMenuRadioItem>
									))}
								</DropdownMenuRadioGroup>
								<DropdownMenuSeparator />
							</>
						) : null}
						<DropdownMenuItem onSelect={openCreate}>
							<Plus />
							{m.workspace_create_title()}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</SidebarMenuItem>
			<CreateWorkspaceDialog onOpenChange={setCreateOpen} open={createOpen} />
		</SidebarMenu>
	);
};
