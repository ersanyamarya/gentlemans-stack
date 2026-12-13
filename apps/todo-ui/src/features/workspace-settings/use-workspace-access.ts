import type { WorkspaceIntent, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { isRoleAllowed } from "@gentlemans-stack/workspace-model";
import { authClient } from "../../lib/auth-client";
import { useActiveWorkspace } from "../workspaces/active-workspace";

/** The signed-in user's role in the active workspace, and what that role may do. UX only: IAM checks every call. */
export const useWorkspaceAccess = () => {
	const { active } = useActiveWorkspace();
	const { data } = authClient.useSession();
	const userId = data?.user.id;
	const role: WorkspaceRole | null = active?.members.find((member) => member.userId === userId)?.role ?? null;

	return {
		active,
		can: (intent: WorkspaceIntent) => (role ? isRoleAllowed(intent, role) : false),
		canManage: role === "owner" || role === "admin",
		role,
		userId,
	};
};
