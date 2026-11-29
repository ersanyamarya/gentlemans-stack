import {
	ActionButton,
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	Label,
	toast,
} from "@gentlemans-stack/design-system";
import type { InvitableRole } from "@gentlemans-stack/workspace-model";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useCallback, useState } from "react";
import { NativeSelect } from "../../components/native-select";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { localizeHref } from "../../paraglide/runtime.js";
import { roleLabel } from "./role-label";
import { showWorkspaceError } from "./workspace-error";

const ROLES: InvitableRole[] = ["admin", "member", "viewer"];

type Created = { email: string; link: string; role: InvitableRole };

/** The link is built from the token only once, here: IAM stores a hash and cannot show it again. */
const inviteLink = (token: string) => `${window.location.origin}${localizeHref(`/dashboard/invite/${token}`)}`;

export const InviteDialog = ({
	onOpenChange,
	open,
	workspaceId,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	workspaceId: string;
}) => {
	const queryClient = useQueryClient();
	const [created, setCreated] = useState<Created | null>(null);
	const create = useMutation(
		iamOrpc.invitations.create.mutationOptions({
			onError: showWorkspaceError,
			onSuccess: async (invitation) => {
				setCreated({ email: invitation.email, link: inviteLink(invitation.token), role: invitation.role });
				await queryClient.invalidateQueries({ queryKey: iamOrpc.invitations.key() });
			},
		})
	);
	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const form = new FormData(event.currentTarget);
			create.mutate({
				email: String(form.get("email") ?? "").trim(),
				role: String(form.get("role")) as InvitableRole,
				workspaceId,
			});
		},
		[create, workspaceId]
	);
	const handleCopy = useCallback(async () => {
		if (created) {
			await navigator.clipboard.writeText(created.link);
			toast.success(m.ws_invite_copied());
		}
	}, [created]);
	const handleDone = useCallback(() => onOpenChange(false), [onOpenChange]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				{created ? (
					<div className="flex flex-col gap-4">
						<DialogHeader>
							<DialogTitle>{m.ws_invite_ready_title()}</DialogTitle>
							<DialogDescription>
								{m.ws_invite_ready_description({ email: created.email, role: roleLabel(created.role) })}
							</DialogDescription>
						</DialogHeader>
						<div className="flex gap-2">
							<Input aria-label={m.ws_invite_ready_title()} readOnly value={created.link} />
							<Button onClick={handleCopy}>
								<Copy />
								{m.ws_invite_copy()}
							</Button>
						</div>
						<ul className="flex flex-col gap-2 text-muted-foreground text-sm">
							<li className="flex items-center gap-2">
								<Check className="size-4" />
								{m.ws_invite_rule_once()}
							</li>
							<li className="flex items-center gap-2">
								<Check className="size-4" />
								{m.ws_invite_rule_expiry()}
							</li>
							<li className="flex items-center gap-2">
								<Check className="size-4" />
								{m.ws_invite_rule_shown_once()}
							</li>
						</ul>
						<DialogFooter>
							<Button onClick={handleDone} variant="outline">
								{m.ws_invite_done()}
							</Button>
						</DialogFooter>
					</div>
				) : (
					<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
						<DialogHeader>
							<DialogTitle>{m.ws_invite_form_title()}</DialogTitle>
							<DialogDescription>{m.ws_invite_form_description()}</DialogDescription>
						</DialogHeader>
						<div className="flex flex-col gap-2">
							<Label htmlFor="invite-email">{m.ws_invite_email_label()}</Label>
							<Input autoComplete="off" id="invite-email" name="email" required type="email" />
						</div>
						<div className="flex flex-col gap-2">
							<Label htmlFor="invite-role">{m.ws_invite_role_label()}</Label>
							<NativeSelect defaultValue="member" id="invite-role" name="role">
								{ROLES.map((role) => (
									<option key={role} value={role}>
										{roleLabel(role)}
									</option>
								))}
							</NativeSelect>
						</div>
						<DialogFooter>
							<ActionButton pending={create.isPending} type="submit">
								{m.ws_invite_create()}
							</ActionButton>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
};
