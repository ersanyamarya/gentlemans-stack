import {
	ActionButton,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@gentlemans-stack/design-system";
import { useAppForm } from "@gentlemans-stack/design-system/form";
import { useCallback } from "react";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { optionalNumber } from "../../lib/form-schemas";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

const SECONDS_PER_DAY = 86_400;

type BanValues = { days: number | undefined; reason: string };

const banSchema = z.object({ days: optionalNumber({ min: 1 }), reason: z.string() });

/** Bans a user (reason and optional length in days) or, for a banned user, lifts the ban. A ban also ends their sessions. */
export const BanDialog = ({ onOpenChange, open, user }: UserDialogProps) => {
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);
	const ban = useAdminAction({
		mutationFn: ({ days, reason }: BanValues) =>
			unwrap(
				authClient.admin.banUser({
					userId: user.id,
					...(reason ? { banReason: reason } : {}),
					...(days ? { banExpiresIn: Math.round(days * SECONDS_PER_DAY) } : {}),
				})
			),
		onDone: close,
		success: m.admin_ban_done(),
	});
	const unban = useAdminAction({
		mutationFn: () => unwrap(authClient.admin.unbanUser({ userId: user.id })),
		onDone: close,
		success: m.admin_unban_done(),
	});
	const onSubmit = useFormDialog({
		reset: false,
		submit: (value: { days?: number; reason: string }) => ban.mutateAsync({ days: value.days, reason: value.reason.trim() }),
	});
	const form = useAppForm({
		defaultValues: { reason: "" } as { days?: number; reason: string },
		onSubmit,
		validators: { onChange: banSchema },
	});
	const handleUnban = useCallback(() => unban.mutateAsync(undefined), [unban]);

	if (user.banned) {
		return (
			<Dialog onOpenChange={onOpenChange} open={open}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{m.admin_unban_title({ email: user.email })}</DialogTitle>
						<DialogDescription>{m.admin_unban_description()}</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<ActionButton onAction={handleUnban}>{m.admin_unban_submit()}</ActionButton>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		);
	}

	return (
		<form.AppForm>
			<form.Dialog
				description={m.admin_ban_description()}
				onOpenChange={onOpenChange}
				open={open}
				submitLabel={m.admin_ban_submit()}
				submitVariant="destructive"
				title={m.admin_ban_title({ email: user.email })}
			>
				<form.AppField name="reason">{(field) => <field.Text label={m.admin_ban_reason()} />}</form.AppField>
				<form.AppField name="days">{(field) => <field.Number label={m.admin_ban_days()} min={1} />}</form.AppField>
			</form.Dialog>
		</form.AppForm>
	);
};
