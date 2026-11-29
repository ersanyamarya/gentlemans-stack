import { ActionButton, Badge, Button, toast } from "@gentlemans-stack/design-system";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { AccountBlock } from "./account-section";

const ACCOUNTS_KEY = ["account", "linked"];

const PROVIDERS = [
	{ id: "github", name: "GitHub" },
	{ id: "discord", name: "Discord" },
] as const;

type Provider = (typeof PROVIDERS)[number];

const ProviderRow = ({
	accountId,
	onLink,
	onUnlink,
	provider,
}: {
	accountId?: string;
	onLink: (id: Provider["id"]) => void;
	onUnlink: (accountId: string) => Promise<unknown>;
	provider: Provider;
}) => {
	const handleLink = useCallback(() => onLink(provider.id), [onLink, provider.id]);
	const handleUnlink = useCallback(() => (accountId ? onUnlink(accountId) : Promise.resolve()), [accountId, onUnlink]);
	const linked = accountId !== undefined;

	return (
		<li className="flex items-center justify-between gap-3 py-3">
			<div className="flex items-center gap-3">
				<span className="font-medium text-sm">{provider.name}</span>
				<Badge variant={linked ? "default" : "secondary"}>{linked ? m.account_linked() : m.account_not_linked()}</Badge>
			</div>
			{linked ? (
				<ActionButton
					confirm={{
						cancelLabel: m.common_cancel(),
						confirmLabel: m.account_unlink(),
						description: m.account_unlink_description({ provider: provider.name }),
						title: m.account_unlink_title({ provider: provider.name }),
					}}
					onAction={handleUnlink}
					size="sm"
					variant="outline"
				>
					{m.account_unlink()}
				</ActionButton>
			) : (
				<Button onClick={handleLink} size="sm" variant="outline">
					{m.account_link()}
				</Button>
			)}
		</li>
	);
};

export const AccountsPanel = () => {
	const queryClient = useQueryClient();
	const accounts = useQuery({ queryFn: () => unwrap(authClient.listAccounts()), queryKey: ACCOUNTS_KEY });
	const link = useMutation({
		mutationFn: (provider: Provider["id"]) => unwrap(authClient.linkSocial({ callbackURL: window.location.href, provider })),
		onError: () => toast.error(m.account_link_error()),
		onSuccess: ({ url }) => {
			if (url) {
				window.location.assign(url);
			}
		},
	});
	const unlink = useMutation({
		mutationFn: (accountId: string) => unwrap(authClient.unlinkAccount({ accountId })),
		onError: () => toast.error(m.account_link_error()),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_KEY }),
	});
	const linkedIds = new Map(accounts.data?.map((account) => [account.providerId, account.id]));
	const handleLink = useCallback((provider: Provider["id"]) => link.mutate(provider), [link]);

	return (
		<AccountBlock description={m.account_accounts_description()} title={m.account_accounts_title()}>
			<ul className="flex flex-col divide-y rounded-lg border bg-card px-4">
				<li className="flex items-center justify-between gap-3 py-3">
					<span className="font-medium text-sm">{m.account_credential()}</span>
					<Badge>{m.account_linked()}</Badge>
				</li>
				{PROVIDERS.map((provider) => (
					<ProviderRow
						accountId={linkedIds.get(provider.id)}
						key={provider.id}
						onLink={handleLink}
						onUnlink={unlink.mutateAsync}
						provider={provider}
					/>
				))}
			</ul>
			{accounts.isError ? <p className="text-destructive text-sm">{m.account_link_error()}</p> : null}
		</AccountBlock>
	);
};
