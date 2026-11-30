import type { WorkspaceRole } from "@gentlemans-stack/workspace-model";
import type { ClientSession } from "mongoose";

/**
 * Called inside the transaction of a member change that applied, so whatever it writes commits or aborts with that change.
 * It must write only through `session`: MongoDB may retry the transaction, which runs the hook again, and a write outside
 * the session would neither roll back nor be deduplicated. A throw aborts the change and propagates to the caller.
 * `before` is the member's role before the change (role change, removal); `after` the role it now has (role change, join).
 */
export type MemberAuditHook = (change: {
	after?: { role: WorkspaceRole };
	before?: { role: WorkspaceRole };
	/** The accepted invitation (`acceptInvitation` only). */
	invitationId?: string;
	session: ClientSession;
	/** The joined workspace (`acceptInvitation` only; a member change already knows it). */
	workspaceId?: string;
}) => Promise<unknown>;
