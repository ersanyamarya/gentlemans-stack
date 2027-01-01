import { useMemo } from "react";
import type { SiteConfig } from "../../lib/site-config";
import { m } from "../../paraglide/messages.js";
import { SiteLayout } from "../site/site-layout";
import { createAccountApi } from "./account-api";
import type { AccountIntent } from "./account-flow";
import { createAccountFlow } from "./account-flow";
import { AccountPanel } from "./account-panel";
import { createFirebaseSignIn } from "./firebase-sign-in";

export const AccountPage = ({ config, intent }: { config: SiteConfig; intent: AccountIntent }) => {
	const flow = useMemo(
		() =>
			config.account
				? createAccountFlow({
						api: createAccountApi({ config: config.account }),
						firebase: createFirebaseSignIn(config.account),
					})
				: undefined,
		[config.account]
	);
	return (
		<SiteLayout supportEmail={config.supportEmail}>
			<h1 className="text-3xl font-bold tracking-tight">{intent === "delete" ? m.delete_title() : m.restore_title()}</h1>
			<p className="text-muted-foreground">{intent === "delete" ? m.delete_intro() : m.restore_intro()}</p>
			{flow ? <AccountPanel flow={flow} intent={intent} /> : <p role="status">{m.account_not_configured()}</p>}
			{config.supportEmail ? (
				<p className="text-muted-foreground text-sm">
					{m.account_help()}{" "}
					<a className="underline" href={`mailto:${config.supportEmail}`}>
						{config.supportEmail}
					</a>
				</p>
			) : null}
		</SiteLayout>
	);
};
