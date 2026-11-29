import { ActionButton, Button, EmptyState, toast } from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { AccountBlock } from "./account-section";

const PASSKEYS_KEY = ["account", "passkeys"];

type Passkey = { createdAt?: Date | string | null; id: string; name?: string | null };

const PasskeyRow = ({ onRemove, passkey }: { onRemove: (id: string) => Promise<unknown>; passkey: Passkey }) => {
	const handleRemove = useCallback(() => onRemove(passkey.id), [onRemove, passkey.id]);

	return (
		<li className="flex items-center justify-between gap-3 py-3">
			<div className="flex items-center gap-3">
				<KeyRound className="size-4 text-muted-foreground" />
				<div className="flex flex-col">
					<span className="font-medium text-sm">{passkey.name || m.account_passkeys_unnamed()}</span>
					{passkey.createdAt ? (
						<span className="text-muted-foreground text-xs tabular-nums">{new Date(passkey.createdAt).toLocaleDateString()}</span>
					) : null}
				</div>
			</div>
			<ActionButton
				confirm={{
					cancelLabel: m.common_cancel(),
					confirmLabel: m.account_passkeys_remove(),
					description: m.account_passkeys_remove_description(),
					title: m.account_passkeys_remove_title(),
				}}
				onAction={handleRemove}
				size="sm"
				variant="outline"
			>
				{m.account_passkeys_remove()}
			</ActionButton>
		</li>
	);
};

export const PasskeyPanel = () => {
	const queryClient = useQueryClient();
	const passkeys = useQuery({ queryFn: () => unwrap(authClient.passkey.listUserPasskeys()), queryKey: PASSKEYS_KEY });
	const refresh = () => queryClient.invalidateQueries({ queryKey: PASSKEYS_KEY });
	const add = useMutation({
		mutationFn: () => unwrap(authClient.passkey.addPasskey()),
		onError: () => toast.error(m.account_passkeys_error()),
		onSuccess: async () => {
			toast.success(m.account_passkeys_added());
			await refresh();
		},
	});
	const remove = useMutation({
		mutationFn: (id: string) => unwrap(authClient.passkey.deletePasskey({ id })),
		onSuccess: refresh,
	});
	const handleAdd = useCallback(() => add.mutate(), [add]);

	return (
		<AccountBlock description={m.account_passkeys_description()} title={m.account_passkeys_title()}>
			{passkeys.data && passkeys.data.length > 0 ? (
				<ul className="flex flex-col divide-y rounded-lg border bg-card px-4">
					{passkeys.data.map((passkey) => (
						<PasskeyRow key={passkey.id} onRemove={remove.mutateAsync} passkey={passkey} />
					))}
				</ul>
			) : null}
			{passkeys.data?.length === 0 ? <EmptyState title={m.account_passkeys_empty()} /> : null}
			{passkeys.isError ? <p className="text-destructive text-sm">{m.account_passkeys_error()}</p> : null}
			<div>
				<Button disabled={add.isPending} onClick={handleAdd} variant="outline">
					{m.account_passkeys_add()}
				</Button>
			</div>
		</AccountBlock>
	);
};
