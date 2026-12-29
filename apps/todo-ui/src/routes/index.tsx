import { Button, LogoMark, Separator, ThemeToggle } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LocaleSwitcher } from "../features/dashboard/locale-switcher";
import { authClient } from "../lib/auth-client";
import { m } from "../paraglide/messages.js";

// Placeholder sections: replace the copy in messages/*.json, or change the list to fit your product.
const features = () => [
	{ body: m.landing_feature_one_body(), title: m.landing_feature_one_title() },
	{ body: m.landing_feature_two_body(), title: m.landing_feature_two_title() },
	{ body: m.landing_feature_three_body(), title: m.landing_feature_three_title() },
];

const sections = () => [
	{ body: m.landing_about_body(), title: m.landing_about_title() },
	{ body: m.landing_contact_body(), title: m.landing_contact_title() },
];

const LandingPage = () => {
	const { data: session } = authClient.useSession();

	return (
		<div className="flex min-h-screen flex-col">
			<header className="bg-background/85 sticky top-0 z-10 border-b backdrop-blur">
				<div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
					<Link className="flex items-center gap-2 font-semibold" to="/">
						<LogoMark className="size-7" />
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
					<h1 className="text-5xl font-bold tracking-tight text-balance md:text-6xl">{m.app_name()}</h1>
					<p className="text-muted-foreground max-w-xl text-lg text-pretty">{m.landing_intro()}</p>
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
				<section className="flex flex-col gap-2">
					<h2 className="text-xl font-semibold tracking-tight">{m.landing_features_title()}</h2>
					<ul className="flex flex-col">
						{features().map(({ body, title }) => (
							<li key={title}>
								<Separator />
								<div className="grid gap-1 py-5 md:grid-cols-[1fr_2fr] md:gap-8">
									<h3 className="font-medium">{title}</h3>
									<p className="text-muted-foreground text-pretty">{body}</p>
								</div>
							</li>
						))}
					</ul>
					<Separator />
				</section>
				{sections().map(({ body, title }) => (
					<section className="flex max-w-xl flex-col gap-2" key={title}>
						<h2 className="text-xl font-semibold tracking-tight">{title}</h2>
						<p className="text-muted-foreground text-pretty">{body}</p>
					</section>
				))}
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
