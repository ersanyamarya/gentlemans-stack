import { m } from "../../paraglide/messages.js";
import { AccountBlock, AccountBlocks } from "./account-section";
import { PasskeyPanel } from "./passkey-panel";
import { PasswordForm } from "./password-form";
import { TwoFactorPanel } from "./two-factor-panel";

export const SecurityPanel = () => (
	<AccountBlocks>
		<AccountBlock title={m.account_tab_password()}>
			<PasswordForm />
		</AccountBlock>
		<TwoFactorPanel />
		<PasskeyPanel />
	</AccountBlocks>
);
