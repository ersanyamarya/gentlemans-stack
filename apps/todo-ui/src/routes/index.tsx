import { Button, ThemeToggle } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LocaleSwitcher } from "../features/dashboard/locale-switcher";
import { authClient } from "../lib/auth-client";
import { m } from "../paraglide/messages.js";

const LandingPage = () => {
	const { data: session } = authClient.useSession();

	return (
		<main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 px-6 py-16">
			<div className="flex items-center justify-between">
				<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">{m.landing_eyebrow()}</p>
				<ThemeToggle />
			</div>
			<div className="flex flex-col gap-4">
				<h1 className="text-balance font-bold text-5xl tracking-tight">{m.landing_title()}</h1>
				<p className="max-w-xl text-pretty text-lg text-muted-foreground">{m.landing_intro()}</p>
			</div>
			<div className="flex flex-wrap gap-3">
				{session ? (
					<Button asChild>
						<Link to="/dashboard">{m.landing_dashboard()}</Link>
					</Button>
				) : (
					<>
						<Button asChild>
							<Link to="/login">{m.landing_sign_in()}</Link>
						</Button>
						<Button asChild variant="outline">
							<Link search={{ mode: "sign-up" }} to="/login">
								{m.landing_sign_up()}
							</Link>
						</Button>
					</>
				)}
			</div>
			<LocaleSwitcher />
		</main>
	);
};

export const Route = createFileRoute("/")({ component: LandingPage });
