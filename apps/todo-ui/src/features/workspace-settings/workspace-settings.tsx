import { Button } from "@gentlemans-stack/design-system";
import { Plus } from "lucide-react";
import { m } from "../../paraglide/messages.js";
import { useActiveWorkspace } from "../workspaces/active-workspace";
import { ActivityTab } from "./activity-tab";
import { GeneralTab } from "./general-tab";
import { InvitesTab } from "./invites-tab";
import { MembersTab } from "./members-tab";
import { useWorkspaceAccess } from "./use-workspace-access";

export const WORKSPACE_SECTIONS = ["activity", "general", "invites", "members"] as const;
export type WorkspaceSection = (typeof WORKSPACE_SECTIONS)[number];

/** The panel for one Workspace section of the settings page, scoped to the active workspace. */
export const WorkspaceSettings = ({ onCreate, section }: { onCreate: () => void; section: WorkspaceSection }) => {
	const { active, can } = useWorkspaceAccess();
	const { isLoading } = useActiveWorkspace();

	if (isLoading) {
		return null;
	}
	if (!active) {
		return (
			<div className="flex flex-col items-start gap-3">
				<p className="text-muted-foreground text-sm">{m.ws_no_workspace()}</p>
				<Button onClick={onCreate}>
					<Plus />
					{m.workspace_create_title()}
				</Button>
			</div>
		);
	}
	if (section === "general") {
		return <GeneralTab workspace={active} />;
	}
	if (section === "activity" && can("audit:read")) {
		return <ActivityTab workspace={active} />;
	}
	if (section === "invites" && can("member:invite")) {
		return <InvitesTab workspace={active} />;
	}
	return <MembersTab workspace={active} />;
};
