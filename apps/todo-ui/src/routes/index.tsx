import { Badge, Button, Separator, ThemeToggle } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ListTodo } from "lucide-react";
import { LocaleSwitcher } from "../features/dashboard/locale-switcher";
import { RebrandStage } from "../features/landing/rebrand-stage";
import { authClient } from "../lib/auth-client";
import { m } from "../paraglide/messages.js";

const features = () => [
	{ body: m.landing_feature_contracts_body(), title: m.landing_feature_contracts_title() },
	{ body: m.landing_feature_identity_body(), title: m.landing_feature_identity_title() },
	{ body: m.landing_feature_forms_body(), title: m.landing_feature_forms_title() },
	{ body: m.landing_feature_tokens_body(), title: m.landing_feature_tokens_title() },
	{ body: m.landing_feature_data_body(), title: m.landing_feature_data_title() },
	{ body: m.landing_feature_quality_body(), title: m.landing_feature_quality_title() },
];

const LandingPage = () => {
	const { data: session } = authClient.useSession();

	return (
		<div className="flex min-h-screen flex-col">
			<header className="sticky top-0 z-10 border-b bg-background/85 backdrop-blur">
				<div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
					<Link className="flex items-center gap-2 font-semibold" to="/">
						<ListTodo className="size-5 text-primary" />
						{m.app_name()}
					</Link>
					<div className="flex items-center gap-2">
						<ThemeToggle />
						<Button asChild size="sm">
							{session ? <Link to="/dashboard">{m.landing_nav_app()}</Link> : <Link to="/login">{m.landing_nav_login()}</Link>}
						</Button>
					</div>
				</div>
			</header>
			<main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 py-16">
				<section className="flex max-w-3xl flex-col items-start gap-6">
					<Badge variant="secondary">{m.landing_eyebrow()}</Badge>
					<h1 className="text-balance font-bold text-5xl tracking-tight md:text-6xl">{m.landing_title()}</h1>
					<p className="max-w-xl text-pretty text-lg text-muted-foreground">{m.landing_intro()}</p>
					<div className="flex flex-wrap gap-3">
						{session ? (
							<Button asChild size="lg">
								<Link to="/dashboard">{m.landing_dashboard()}</Link>
							</Button>
						) : (
							<>
								<Button asChild size="lg">
									<Link to="/login">{m.landing_sign_in()}</Link>
								</Button>
								<Button asChild size="lg" variant="outline">
									<Link search={{ mode: "sign-up" }} to="/login">
										{m.landing_sign_up()}
									</Link>
								</Button>
							</>
						)}
					</div>
				</section>
				<RebrandStage />
				<section className="flex flex-col gap-2">
					<h2 className="font-semibold text-xl tracking-tight">{m.landing_features_title()}</h2>
					<ul className="flex flex-col">
						{features().map(({ body, title }) => (
							<li key={title}>
								<Separator />
								<div className="grid gap-1 py-5 md:grid-cols-[1fr_2fr] md:gap-8">
									<h3 className="font-medium">{title}</h3>
									<p className="text-pretty text-muted-foreground">{body}</p>
								</div>
							</li>
						))}
					</ul>
					<Separator />
				</section>
			</main>
			<footer className="border-t">
				<div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
					<span className="text-muted-foreground text-sm">{m.app_name()}</span>
					<LocaleSwitcher />
				</div>
			</footer>
		</div>
	);
};

export const Route = createFileRoute("/")({ component: LandingPage });
