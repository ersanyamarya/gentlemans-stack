import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { CookieSettingsButton } from "../components/cookie-consent";
import { CLARITY_ID } from "../lib/clarity";
import { AUTHOR, GITHUB_URL, pageHead, SITE_NAME } from "../lib/seo";

const LINK = "text-foreground font-medium underline";

const Section = ({ children, title }: { children: ReactNode; title: string }) => (
	<section className="flex flex-col gap-3">
		<h2 className="text-xl font-semibold tracking-tight">{title}</h2>
		{children}
	</section>
);

const AnalyticsSection = () => (
	<Section title="Analytics">
		<p>
			This site loads Microsoft Clarity for every visitor. Microsoft receives the pages you open, your clicks, scrolling and mouse
			movement, your browser, device type and screen size, the page that sent you here, and your IP address, from which it derives
			your country. We see this as statistics, heatmaps and replays of page visits.
		</p>
		<p>
			<strong className="text-foreground">Until you accept, or after you reject:</strong> we tell Clarity to use no cookies. It
			gives each page view a new random ID, so it cannot connect one page to the next. Rejecting does not stop Clarity itself.
		</p>
		<p>
			<strong className="text-foreground">After you accept:</strong> Clarity sets two cookies on this site. <code>_clck</code> holds
			a random ID that recognises your browser for up to a year, and <code>_clsk</code> joins the pages of one visit for up to a
			day. We never allow its advertising cookies.
		</p>
		<p>
			What Microsoft does with the data is in the{" "}
			<a className={LINK} href="https://privacy.microsoft.com/privacystatement">
				Microsoft Privacy Statement
			</a>
			.
		</p>
		<CookieSettingsButton className={`${LINK} self-start`} />
	</Section>
);

const PrivacyPage = () => (
	<main className="text-muted-foreground mx-auto flex w-full max-w-2xl flex-col gap-10 px-6 py-16 text-pretty wrap-anywhere">
		<header className="flex flex-col gap-3">
			<h1 className="text-foreground text-4xl font-bold tracking-tight">Privacy</h1>
			<p>
				What this website collects, and who gets it. {SITE_NAME} is made by{" "}
				<a className={LINK} href={AUTHOR.url}>
					{AUTHOR.name}
				</a>
				. The site has no accounts and no forms. This page is about the website only, not about products built with the stack.
			</p>
		</header>
		{CLARITY_ID ? (
			<AnalyticsSection />
		) : (
			<Section title="Analytics">
				<p>This site has no analytics and sets no cookies.</p>
			</Section>
		)}
		<Section title="Hosting">
			<p>
				The site is served by GitHub Pages. GitHub receives your IP address with every request and logs it for security. See the{" "}
				<a className={LINK} href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
					GitHub Privacy Statement
				</a>
				.
			</p>
		</Section>
		<Section title="In your browser">
			<p>
				Your browser keeps your light or dark theme{CLARITY_ID ? " and your cookie choice" : ""} in local storage. Neither is sent
				to us. Fonts come from this site, and the search runs in your browser.
			</p>
		</Section>
		<Section title="Questions">
			<p>
				Open an issue on{" "}
				<a className={LINK} href={`${GITHUB_URL}/issues`}>
					GitHub
				</a>
				. Issues are public, so leave personal details out.
			</p>
		</Section>
		<Link className={LINK} to="/">
			Go to the start page
		</Link>
	</main>
);

export const Route = createFileRoute("/privacy")({
	component: PrivacyPage,
	head: () =>
		pageHead({
			description: `What the ${SITE_NAME} website collects about visitors, and who receives it.`,
			path: "/privacy",
			title: `Privacy | ${SITE_NAME}`,
		}),
});
