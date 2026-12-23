import { Button } from "@gentlemans-stack/design-system";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { authClient } from "../../lib/auth-client";
import { useHashToken } from "../../lib/use-hash-token";
import { m } from "../../paraglide/messages.js";
import { recoveryErrorMessage } from "./recovery-error";
import { RecoveryPage } from "./recovery-page";

type Status = "failed" | "idle" | "invalid" | "pending" | "resent" | "verified";

const BAD_TOKEN_CODES = new Set(["INVALID_TOKEN", "TOKEN_EXPIRED"]);

const useVerification = (token: string | null | undefined) => {
	const { data: session, refetch } = authClient.useSession();
	const [status, setStatus] = useState<Status>("idle");
	const [failure, setFailure] = useState<unknown>(null);

	// Only a click verifies: a mail scanner opens links, and opening this page must change nothing.
	const verify = async () => {
		setStatus("pending");
		const error = await authClient.verifyEmail({ query: { token: token ?? "" } }).then(
			(result) => result.error,
			(cause: unknown) => cause as { code?: string }
		);
		if (!error) {
			// Skip the cookie cache, so the account page shows the verified state at once.
			await authClient.getSession({ query: { disableCookieCache: true } });
			await refetch();
			setStatus("verified");
			return;
		}
		setFailure(error);
		setStatus(BAD_TOKEN_CODES.has(error.code ?? "") ? "invalid" : "failed");
	};

	const resend = async () => {
		if (!session) {
			return;
		}
		setStatus("pending");
		const error = await authClient.sendVerificationEmail({ email: session.user.email }).then(
			(result) => result.error,
			(cause: unknown) => cause
		);
		setFailure(error);
		setStatus(error ? "failed" : "resent");
	};

	return { failure, resend, signedIn: Boolean(session), status, verify };
};

export const VerifyEmail = () => {
	const token = useHashToken();
	const { failure, resend, signedIn, status, verify } = useVerification(token);
	const badLink = token === null || status === "invalid";
	const canConfirm = Boolean(token) && !badLink && status !== "verified" && status !== "resent";

	return (
		<RecoveryPage title={m.verify_title()}>
			{status === "verified" ? <p role="status">{m.verify_done()}</p> : null}
			{status === "resent" ? <p role="status">{m.verify_resent()}</p> : null}
			{status === "failed" ? (
				<p className="text-destructive text-sm" role="alert">
					{recoveryErrorMessage(failure)}
				</p>
			) : null}
			{canConfirm ? (
				<Button disabled={status === "pending"} onClick={verify} type="button">
					{m.verify_submit()}
				</Button>
			) : null}
			{badLink ? <p role="alert">{m.verify_link_invalid()}</p> : null}
			{badLink && signedIn ? (
				<Button onClick={resend} type="button">
					{m.verify_resend()}
				</Button>
			) : null}
			<Link className="text-muted-foreground text-sm underline" to={signedIn ? "/dashboard/todos" : "/login"}>
				{signedIn ? m.verify_to_app() : m.recovery_to_sign_in()}
			</Link>
		</RecoveryPage>
	);
};
