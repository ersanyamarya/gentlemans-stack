import { Button, Card, Input } from "@gentlemans-stack/design-system";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { authClient } from "../lib/auth-client";
import { toSafeRedirect } from "../lib/safe-redirect";
import { m } from "../paraglide/messages.js";

type LoginSearch = { mode?: "sign-up"; redirect?: string };

export const LoginPage = () => {
	const { mode, redirect } = Route.useSearch();
	const navigate = useNavigate();
	const isSignUp = mode === "sign-up";
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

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
			await navigate({ to: toSafeRedirect(redirect) });
		},
		[isSignUp, navigate, redirect]
	);

	return (
		<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
			<h1 className="font-bold text-3xl tracking-tight">{isSignUp ? m.login_sign_up_title() : m.login_sign_in_title()}</h1>
			<Card className="p-6">
				<form className="flex flex-col gap-4" method="post" onSubmit={handleSubmit}>
					{isSignUp ? <Input aria-label={m.login_name()} name="name" placeholder={m.login_name()} required /> : null}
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
				</form>
			</Card>
			<Link
				className="text-muted-foreground text-sm underline"
				search={{ mode: isSignUp ? undefined : "sign-up", redirect }}
				to="/login"
			>
				{isSignUp ? m.login_switch_to_sign_in() : m.login_switch_to_sign_up()}
			</Link>
		</main>
	);
};

export const Route = createFileRoute("/login")({
	component: LoginPage,
	validateSearch: (search: Record<string, unknown>): LoginSearch => ({
		mode: search.mode === "sign-up" ? "sign-up" : undefined,
		redirect: typeof search.redirect === "string" ? search.redirect : undefined,
	}),
});
