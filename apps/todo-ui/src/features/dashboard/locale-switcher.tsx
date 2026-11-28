import { getLocaleLinks } from "@gentlemans-stack/design-system";
import { m } from "../../paraglide/messages.js";
import { deLocalizeHref, getLocale, locales, localizeHref } from "../../paraglide/runtime.js";

export const LocaleSwitcher = () => {
	const localeLinks = getLocaleLinks({
		currentLocale: getLocale(),
		deLocalizeHref,
		locales,
		localizeHref,
		path: deLocalizeHref("/"),
	});

	return (
		<nav aria-label={m.locale_navigation()} className="flex flex-wrap items-center gap-2">
			{localeLinks.map((link) => (
				<a
					aria-current={link.active ? "page" : undefined}
					className="rounded-lg border px-3 py-1 font-medium text-sm hover:bg-muted"
					href={link.href}
					key={link.locale}
				>
					{link.locale}
				</a>
			))}
		</nav>
	);
};
