import {
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@gentlemans-stack/design-system";
import { Building2, Plus } from "lucide-react";
import { m } from "../../paraglide/messages.js";
import { useActiveWorkspace } from "./active-workspace";

/** The Workspace submenu of the profile menu: switch the active workspace or create one. */
export const WorkspaceMenuItems = ({ onCreate }: { onCreate: () => void }) => {
	const { active, setActiveId, workspaces } = useActiveWorkspace();

	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger>
				<Building2 />
				<span className="truncate">{active?.name ?? m.menu_workspace()}</span>
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent>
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
				<DropdownMenuItem onSelect={onCreate}>
					<Plus />
					{m.workspace_create_title()}
				</DropdownMenuItem>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
};
