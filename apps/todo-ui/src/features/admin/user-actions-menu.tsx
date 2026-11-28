import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@gentlemans-stack/design-system";
import { Ellipsis } from "lucide-react";
import { useCallback, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { m } from "../../paraglide/messages.js";
import type { AdminUser } from "./admin-user";
import { BanDialog } from "./ban-dialog";
import { ImpersonateDialog } from "./impersonate-dialog";
import { RemoveUserDialog } from "./remove-user-dialog";
import { RoleDialog } from "./role-dialog";
import { SetPasswordDialog } from "./set-password-dialog";
import { UserSessionsDialog } from "./user-sessions-dialog";

type Action = "ban" | "impersonate" | "password" | "remove" | "role" | "sessions";

type ActionItemProps = { action: Action; disabled?: boolean; label: string; onChoose: (action: Action) => void };

const ActionItem = ({ action, disabled, label, onChoose }: ActionItemProps) => {
	const handleSelect = useCallback(() => onChoose(action), [action, onChoose]);
	return (
		<DropdownMenuItem disabled={disabled} onSelect={handleSelect}>
			{label}
		</DropdownMenuItem>
	);
};

/**
 * One menu per row. Ban, remove, impersonate and role change are disabled on the signed-in admin's own row; IAM refuses them too
 * (see `services/iam-service/src/lib/auth.ts`), so this is only to avoid offering a button that cannot work.
 */
export const UserActionsMenu = ({ user }: { user: AdminUser }) => {
	const { data } = authClient.useSession();
	const isSelf = data?.user.id === user.id;
	const [action, setAction] = useState<Action | null>(null);
	const handleOpenChange = useCallback((open: boolean) => setAction((current) => (open ? current : null)), []);

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button aria-label={m.admin_actions_open({ email: user.email })} size="icon" variant="ghost">
						<Ellipsis />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<ActionItem action="role" disabled={isSelf} label={m.admin_action_role()} onChoose={setAction} />
					<ActionItem
						action="ban"
						disabled={isSelf}
						label={user.banned ? m.admin_action_unban() : m.admin_action_ban()}
						onChoose={setAction}
					/>
					<ActionItem action="sessions" label={m.admin_action_sessions()} onChoose={setAction} />
					<ActionItem
						action="impersonate"
						disabled={isSelf || user.role === "admin" || Boolean(user.banned)}
						label={m.admin_action_impersonate()}
						onChoose={setAction}
					/>
					<ActionItem action="password" label={m.admin_action_password()} onChoose={setAction} />
					<ActionItem action="remove" disabled={isSelf} label={m.admin_action_remove()} onChoose={setAction} />
				</DropdownMenuContent>
			</DropdownMenu>
			{action === "role" ? <RoleDialog onOpenChange={handleOpenChange} open user={user} /> : null}
			{action === "ban" ? <BanDialog onOpenChange={handleOpenChange} open user={user} /> : null}
			{action === "sessions" ? <UserSessionsDialog onOpenChange={handleOpenChange} open user={user} /> : null}
			{action === "impersonate" ? <ImpersonateDialog onOpenChange={handleOpenChange} open user={user} /> : null}
			{action === "password" ? <SetPasswordDialog onOpenChange={handleOpenChange} open user={user} /> : null}
			{action === "remove" ? <RemoveUserDialog onOpenChange={handleOpenChange} open user={user} /> : null}
		</>
	);
};
