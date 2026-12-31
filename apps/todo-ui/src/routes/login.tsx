import { Button, Card, Input, LogoMark } from "@gentlemans-stack/design-system";
import { USER_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { authClient } from "../lib/auth-client";
import { toSafeRedirect } from "../lib/safe-redirect";
import { m } from "../paraglide/messages.js";

type LoginSearch = { mode?: "sign-up"; redirect?: string; reset?: "done" };

const LoginPage = () => {
	const { mode, redirect, reset } = Route.useSearch();
	const navigate = useNavigate();
	const isSignUp = mode === "sign-up";
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [needsCode, setNeedsCode] = useState(false);

	// The server never sees the fragment, so the links get it after hydration.
	const [hash, setHash] = useState("");
	useEffect(() => setHash(window.location.hash.slice(1)), []);

	// An invite link carries its token in the fragment, which only the browser has: take it along.
	const goOn = useCallback(
		() => navigate({ hash: window.location.hash.slice(1), to: toSafeRedirect(redirect) }),
		[navigate, redirect]
	);

	const handleSubmit = useCallback(
		async (event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const form = new FormData(event.currentTarget);
			const email = String(form.get("email"));
			const password = String(form.get("password"));
			setPending(true);
			setError(null);
			const result = isSignUp
				? await authClient.signUp.email({ email, name: String(form.get("name")), password })
				: await authClient.signIn.email({ email, password });
			setPending(false);
			if (result.error) {
				setError(isSignUp ? m.login_sign_up_error() : m.login_sign_in_error());
				return;
			}
			if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
				setNeedsCode(true);
				return;
			}
			await goOn();
		},
		[goOn, isSignUp]
	);

	const handleCode = useCallback(
		async (event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			setPending(true);
			setError(null);
			const result = await authClient.twoFactor.verifyTotp({ code: String(new FormData(event.currentTarget).get("code")) });
			setPending(false);
			if (result.error) {
				setError(m.login_code_error());
				return;
			}
			await goOn();
		},
		[goOn]
	);

	const handlePasskey = useCallback(async () => {
		setError(null);
		const result = await authClient.signIn.passkey();
		if (result?.error) {
			setError(m.login_passkey_error());
			return;
		}
		await goOn();
	}, [goOn]);

	return (
		<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
			<LogoMark className="size-10" />
			<h1 className="text-3xl font-bold tracking-tight">{isSignUp ? m.login_sign_up_title() : m.login_sign_in_title()}</h1>
			{reset ? <p role="status">{m.login_reset_done()}</p> : null}
			<Card className="p-6">
				{needsCode ? (
					<form className="flex flex-col gap-4" method="post" onSubmit={handleCode}>
						<p className="text-muted-foreground text-sm">{m.login_code_intro()}</p>
						<Input
							aria-label={m.login_code()}
							autoComplete="one-time-code"
							inputMode="numeric"
							maxLength={6}
							name="code"
							placeholder={m.login_code()}
							required
						/>
						{error ? (
							<p className="text-destructive text-sm" role="alert">
								{error}
							</p>
						) : null}
						<Button disabled={pending} type="submit">
							{m.login_code_submit()}
						</Button>
					</form>
				) : (
					<form className="flex flex-col gap-4" method="post" onSubmit={handleSubmit}>
						{isSignUp ? (
							<Input
								aria-label={m.login_name()}
								maxLength={USER_NAME_MAX_LENGTH}
								name="name"
								placeholder={m.login_name()}
								required
							/>
						) : null}
						<Input aria-label={m.login_email()} name="email" placeholder={m.login_email()} required type="email" />
						<Input
							aria-label={m.login_password()}
							minLength={8}
							name="password"
							placeholder={m.login_password()}
							required
							type="password"
						/>
						{error ? (
							<p className="text-destructive text-sm" role="alert">
								{error}
							</p>
						) : null}
						<Button disabled={pending} type="submit">
							{isSignUp ? m.login_sign_up_submit() : m.login_sign_in_submit()}
						</Button>
						{isSignUp ? null : (
							<Button onClick={handlePasskey} type="button" variant="outline">
								{m.login_passkey()}
							</Button>
						)}
					</form>
				)}
			</Card>
			{isSignUp ? null : (
				<Link className="text-muted-foreground text-sm underline" to="/forgot-password">
					{m.forgot_link()}
				</Link>
			)}
			<Link
				className="text-muted-foreground text-sm underline"
				hash={hash}
				search={{ mode: isSignUp ? undefined : "sign-up", redirect }}
				to="/login"
			>
				{isSignUp ? m.login_switch_to_sign_in() : m.login_switch_to_sign_up()}
			</Link>
			<Link className="text-muted-foreground text-sm underline" to="/privacy">
				{m.login_privacy()}
			</Link>
		</main>
	);
};

export const Route = createFileRoute("/login")({
	component: LoginPage,
	validateSearch: (search: Record<string, unknown>): LoginSearch => ({
		mode: search.mode === "sign-up" ? "sign-up" : undefined,
		redirect: typeof search.redirect === "string" ? search.redirect : undefined,
		reset: search.reset === "done" ? "done" : undefined,
	}),
});
