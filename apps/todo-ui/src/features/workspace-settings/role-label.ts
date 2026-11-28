import type { WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { m } from "../../paraglide/messages.js";

export const roleLabel = (role: WorkspaceRole) => {
	const labels: Record<WorkspaceRole, () => string> = {
		admin: m.role_admin,
		member: m.role_member,
		owner: m.role_owner,
		viewer: m.role_viewer,
	};
	return labels[role]();
};
