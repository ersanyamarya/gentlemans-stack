import { Tabs, TabsContent, TabsList, TabsTrigger } from "@gentlemans-stack/design-system";
import { m } from "../../paraglide/messages.js";
import { PageHeader } from "../dashboard/page-header";
import { useActiveWorkspace } from "../workspaces/active-workspace";
import { GeneralTab } from "./general-tab";
import { InvitesTab } from "./invites-tab";
import { MembersTab } from "./members-tab";
import { roleLabel } from "./role-label";
import { useWorkspaceAccess } from "./use-workspace-access";

export const WorkspaceSettings = () => {
	const { active, can, role } = useWorkspaceAccess();
	const { isLoading } = useActiveWorkspace();

	if (isLoading) {
		return null;
	}
	if (!(active && role)) {
		return <PageHeader description={m.ws_no_workspace()} title={m.ws_title()} />;
	}

	return (
		<>
			<PageHeader description={m.ws_description({ name: active.name, role: roleLabel(role) })} title={m.ws_title()} />
			<Tabs defaultValue="members">
				<TabsList>
					<TabsTrigger value="general">{m.ws_tab_general()}</TabsTrigger>
					<TabsTrigger value="members">{m.ws_tab_members()}</TabsTrigger>
					{can("member:invite") ? <TabsTrigger value="invites">{m.ws_tab_invites()}</TabsTrigger> : null}
				</TabsList>
				<TabsContent className="pt-4" value="general">
					<GeneralTab workspace={active} />
				</TabsContent>
				<TabsContent className="pt-4" value="members">
					<MembersTab workspace={active} />
				</TabsContent>
				{can("member:invite") ? (
					<TabsContent className="pt-4" value="invites">
						<InvitesTab workspace={active} />
					</TabsContent>
				) : null}
			</Tabs>
		</>
	);
};
