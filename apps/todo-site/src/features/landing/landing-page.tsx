import { buttonVariants } from "@gentlemans-stack/design-system";
import type { SiteConfig } from "../../lib/site-config";
import { m } from "../../paraglide/messages.js";
import { SiteLayout } from "../site/site-layout";
import { PICTURES } from "./pictures";

const FEATURES = [
	{ description: m.feature_offline_description, title: m.feature_offline_title },
	{ description: m.feature_workspaces_description, title: m.feature_workspaces_title },
	{ description: m.feature_yours_description, title: m.feature_yours_title },
];

// A hidden lazy image is not downloaded, so each visitor loads one theme.
const THEMES = [
	{ className: "dark:hidden", theme: "light" },
	{ className: "hidden dark:block", theme: "dark" },
];

const StoreLink = ({ href, label }: { href?: string; label: string }) =>
	href ? (
		<a className={buttonVariants()} href={href}>
			{label}
		</a>
	) : (
		<span className="text-muted-foreground rounded-md border border-dashed px-4 py-2 text-sm">
			{m.store_soon({ store: label })}
		</span>
	);

export const LandingPage = ({ config }: { config: SiteConfig }) => (
	<SiteLayout supportEmail={config.supportEmail}>
		<div className="flex flex-col gap-4 py-6">
			<h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">{m.home_title()}</h1>
			<p className="text-muted-foreground max-w-2xl text-lg leading-8 text-pretty">{m.home_description()}</p>
			<div className="flex flex-wrap gap-3">
				<StoreLink href={config.appStoreUrl} label="App Store" />
				<StoreLink href={config.playStoreUrl} label="Google Play" />
			</div>
		</div>
		<section aria-labelledby="pictures" className="flex flex-col gap-4">
			<h2 className="text-xl font-semibold" id="pictures">
				{m.pictures_title()}
			</h2>
			<ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
				{PICTURES.map(({ caption, screen }) => (
					<li key={screen}>
						<figure className="flex flex-col gap-2">
							{THEMES.map(({ className, theme }) => (
								<img
									alt=""
									className={`w-full rounded-lg border ${className}`}
									height={1391}
									key={theme}
									loading="lazy"
									src={`/shots/iphone-${screen}-${theme}.webp`}
									width={640}
								/>
							))}
							<figcaption className="text-sm">{caption()}</figcaption>
						</figure>
					</li>
				))}
			</ul>
		</section>
		<ul className="grid grid-cols-1 gap-6 sm:grid-cols-3">
			{FEATURES.map(({ description, title }) => (
				<li key={title()}>
					<h2 className="font-semibold">{title()}</h2>
					<p className="text-muted-foreground text-sm">{description()}</p>
				</li>
			))}
		</ul>
	</SiteLayout>
);
