import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	toast,
} from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { INVITABLE_ROLES, INVITE_EMAIL_MAX_LENGTH, type InvitableRole } from "@gentlemans-stack/workspace-model";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useCallback, useState } from "react";
import { z } from "zod";
import { email } from "../../lib/form-schemas";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { localizeHref } from "../../paraglide/runtime.js";
import { roleLabel } from "./role-label";
import { showWorkspaceError } from "./workspace-error";

/** The API creates one invitation per call, so a batch is one call per row. */
export const MAX_INVITES = 10;

const inviteSchema = z
	.object({
		invites: z
			.array(z.object({ email: email({ max: INVITE_EMAIL_MAX_LENGTH }), role: z.enum(INVITABLE_ROLES) }))
			.min(1)
			.max(MAX_INVITES),
	})
	.superRefine(({ invites }, ctx) => {
		const seen = new Set<string>();
		invites.forEach((invite, index) => {
			const key = invite.email.trim().toLowerCase();
			if (seen.has(key)) {
				ctx.addIssue({ code: "custom", message: m.ws_invite_duplicate(), path: ["invites", index, "email"] });
			}
			seen.add(key);
		});
	});

const roleOptions = () => INVITABLE_ROLES.map((role) => ({ label: roleLabel(role), value: role }));

const newInvite = { email: "", role: "member" };

type Created = { email: string; link: string; role: InvitableRole };

/** The link is built from the token only once, here: IAM stores a hash and cannot show it again. */
const inviteLink = (token: string) => `${window.location.origin}${localizeHref(`/dashboard/invite/${token}`)}`;

const CreatedRow = ({ created }: { created: Created }) => {
	const handleCopy = useCallback(async () => {
		await navigator.clipboard.writeText(created.link);
		toast.success(m.ws_invite_copied());
	}, [created.link]);

	return (
		<li className="flex flex-col gap-1">
			<span className="text-sm">
				{created.email} · {roleLabel(created.role)}
			</span>
			<div className="flex gap-2">
				<Input aria-label={created.email} readOnly value={created.link} />
				<Button onClick={handleCopy}>
					<Copy />
					{m.ws_invite_copy()}
				</Button>
			</div>
		</li>
	);
};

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
	const [created, setCreated] = useState<Created[]>([]);
	const [done, setDone] = useState(false);
	const create = useMutation(iamOrpc.invitations.create.mutationOptions());
	const form = useAppForm({
		defaultValues: { invites: [newInvite] },
		onSubmit: async ({ formApi, value }) => {
			const results = await Promise.allSettled(
				value.invites.map((invite) =>
					create.mutateAsync({ email: invite.email.trim(), role: invite.role as InvitableRole, workspaceId })
				)
			);
			const made: Created[] = [];
			const failed: typeof value.invites = [];
			results.forEach((result, index) => {
				const invite = value.invites[index];
				if (result.status === "fulfilled") {
					made.push({ email: result.value.email, link: inviteLink(result.value.token), role: result.value.role });
				} else if (invite) {
					failed.push(invite);
				}
			});
			setCreated((previous) => [...previous, ...made]);
			if (made.length > 0) {
				await queryClient.invalidateQueries({ queryKey: iamOrpc.invitations.key() });
			}
			if (failed.length === 0) {
				setDone(true);
				return;
			}
			// Only the rows that failed stay in the form, so a retry does not invite the others twice.
			const firstFailure = results.find((result) => result.status === "rejected");
			showWorkspaceError(firstFailure?.status === "rejected" ? firstFailure.reason : undefined);
			formApi.setFieldValue("invites", failed);
		},
		validators: { onChange: inviteSchema },
	});
	const handleDone = useCallback(() => onOpenChange(false), [onOpenChange]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				{done ? (
					<div className="flex flex-col gap-4">
						<DialogHeader>
							<DialogTitle>{m.ws_invite_ready_title()}</DialogTitle>
							<DialogDescription>{m.ws_invite_ready_description()}</DialogDescription>
						</DialogHeader>
						<ul className="flex flex-col gap-3">
							{created.map((item) => (
								<CreatedRow created={item} key={item.link} />
							))}
						</ul>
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
					<form.AppForm>
						<form.Form className="flex flex-col gap-4">
							<DialogHeader>
								<DialogTitle>{m.ws_invite_form_title()}</DialogTitle>
								<DialogDescription>{m.ws_invite_form_description()}</DialogDescription>
							</DialogHeader>
							<form.AppField mode="array" name="invites">
								{(field) => (
									<field.Array
										addLabel={m.ws_invite_add()}
										hideLabel
										label={m.ws_invite_list_label()}
										max={MAX_INVITES}
										min={1}
										moveDownLabel={m.ws_invite_move_down()}
										moveUpLabel={m.ws_invite_move_up()}
										newItem={newInvite}
										removeLabel={m.ws_invite_remove()}
									>
										{(index) => (
											<div className="flex items-start gap-2">
												<div className="min-w-0 flex-1">
													<form.AppField name={`invites[${index}].email`}>
														{(row) => (
															<row.Text
																autoComplete="off"
																hideLabel
																label={`${m.ws_invite_email_label()} ${index + 1}`}
																maxLength={INVITE_EMAIL_MAX_LENGTH}
																type="email"
															/>
														)}
													</form.AppField>
												</div>
												<div className="w-36 shrink-0">
													<form.AppField name={`invites[${index}].role`}>
														{(row) => (
															<row.Select
																hideLabel
																label={`${m.ws_invite_role_label()} ${index + 1}`}
																options={roleOptions()}
																variant="select"
															/>
														)}
													</form.AppField>
												</div>
											</div>
										)}
									</field.Array>
								)}
							</form.AppField>
							<DialogFooter>
								<form.SubmitButton>{m.ws_invite_create()}</form.SubmitButton>
							</DialogFooter>
						</form.Form>
					</form.AppForm>
				)}
			</DialogContent>
		</Dialog>
	);
};
