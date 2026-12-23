import { Button, Input } from "@gentlemans-stack/design-system";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { authClient } from "../../lib/auth-client";
import { m } from "../../paraglide/messages.js";
import { recoveryErrorMessage } from "./recovery-error";
import { RecoveryPage } from "./recovery-page";

export const ForgotPassword = () => {
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [sent, setSent] = useState(false);

	const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const email = String(new FormData(event.currentTarget).get("email"));
		setPending(true);
		setError(null);
		const failed = await authClient.requestPasswordReset({ email }).then(
			(result) => result.error,
			(cause: unknown) => cause
		);
		setPending(false);
		if (failed) {
			// The server answers the same for every address, so a failure here says nothing about the account.
			setError(recoveryErrorMessage(failed));
			return;
		}
		setSent(true);
	};

	return (
		<RecoveryPage title={m.forgot_title()}>
			{sent ? (
				<p role="status">{m.forgot_sent()}</p>
			) : (
				<form className="flex flex-col gap-4" method="post" onSubmit={handleSubmit}>
					<p className="text-muted-foreground text-sm">{m.forgot_intro()}</p>
					<Input aria-label={m.login_email()} name="email" placeholder={m.login_email()} required type="email" />
					{error ? (
						<p className="text-destructive text-sm" role="alert">
							{error}
						</p>
					) : null}
					<Button disabled={pending} type="submit">
						{m.forgot_submit()}
					</Button>
				</form>
			)}
			<Link className="text-muted-foreground text-sm underline" to="/login">
				{m.recovery_to_sign_in()}
			</Link>
		</RecoveryPage>
	);
};
