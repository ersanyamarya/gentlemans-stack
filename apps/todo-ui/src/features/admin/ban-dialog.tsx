import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Input,
	Label,
} from "@gentlemans-stack/design-system";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import type { UserDialogProps } from "./admin-user";
import { useAdminAction } from "./use-admin-action";

const SECONDS_PER_DAY = 86_400;

type BanValues = { days: number | undefined; reason: string };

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
	const handleBan = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const form = new FormData(event.currentTarget);
			const days = Number(form.get("days"));
			ban.mutate({ days: days > 0 ? days : undefined, reason: String(form.get("reason")).trim() });
		},
		[ban]
	);
	const handleUnban = useCallback(() => unban.mutate(undefined), [unban]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				{user.banned ? (
					<>
						<DialogHeader>
							<DialogTitle>{m.admin_unban_title({ email: user.email })}</DialogTitle>
							<DialogDescription>{m.admin_unban_description()}</DialogDescription>
						</DialogHeader>
						<DialogFooter>
							<Button disabled={unban.isPending} onClick={handleUnban}>
								{m.admin_unban_submit()}
							</Button>
						</DialogFooter>
					</>
				) : (
					<>
						<DialogHeader>
							<DialogTitle>{m.admin_ban_title({ email: user.email })}</DialogTitle>
							<DialogDescription>{m.admin_ban_description()}</DialogDescription>
						</DialogHeader>
						<form className="flex flex-col gap-4" onSubmit={handleBan}>
							<div className="flex flex-col gap-2">
								<Label htmlFor="ban-reason">{m.admin_ban_reason()}</Label>
								<Input id="ban-reason" name="reason" />
							</div>
							<div className="flex flex-col gap-2">
								<Label htmlFor="ban-days">{m.admin_ban_days()}</Label>
								<Input id="ban-days" min={1} name="days" type="number" />
							</div>
							<DialogFooter>
								<Button disabled={ban.isPending} type="submit" variant="destructive">
									{m.admin_ban_submit()}
								</Button>
							</DialogFooter>
						</form>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
};
