import { getLocaleLinks, ThemeToggle } from "@gentlemans-stack/design-system";
import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { m } from "../../paraglide/messages.js";
import { deLocalizeHref, getLocale, locales, localizeHref } from "../../paraglide/runtime.js";

export const SiteLayout = ({ children, supportEmail }: { children: ReactNode; supportEmail?: string }) => {
	const path = useLocation({ select: (location) => location.pathname });
	const localeLinks = getLocaleLinks({ currentLocale: getLocale(), deLocalizeHref, locales, localizeHref, path });
	return (
		<div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-10 px-6 py-8">
			<header className="flex flex-wrap items-center justify-between gap-3">
				<Link className="text-lg font-bold" to="/">
					{m.app_name()}
				</Link>
				<nav aria-label={m.locale_navigation()} className="flex items-center gap-2">
					{localeLinks.map((link) => (
						<a
							aria-current={link.active ? "page" : undefined}
							className="hover:bg-muted aria-[current=page]:bg-muted rounded-md border px-3 py-1 text-sm uppercase"
							href={link.href}
							hrefLang={link.locale}
							key={link.locale}
						>
							{link.locale}
						</a>
					))}
					<ThemeToggle />
				</nav>
			</header>
			<main className="flex flex-1 flex-col gap-6">{children}</main>
			<footer className="flex flex-wrap gap-4 border-t pt-4 text-sm">
				<Link className="underline" to="/privacy">
					{m.nav_privacy()}
				</Link>
				<Link className="underline" to="/terms">
					{m.nav_terms()}
				</Link>
				<Link className="underline" to="/account/delete">
					{m.delete_title()}
				</Link>
				<Link className="underline" to="/account/restore">
					{m.restore_title()}
				</Link>
				{supportEmail ? (
					<a className="underline" href={`mailto:${supportEmail}`}>
						{supportEmail}
					</a>
				) : null}
			</footer>
		</div>
	);
};
