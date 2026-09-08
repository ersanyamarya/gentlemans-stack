export type LocaleLink<TLocale extends string> = {
	active: boolean;
	href: string;
	locale: TLocale;
};

export type LocaleLinksOptions<TLocale extends string> = {
	/** The locale currently being viewed. */
	currentLocale: TLocale;
	/** Strips any locale prefix from `path`, from the consuming app's generated Paraglide runtime. */
	deLocalizeHref: (path: string) => string;
	/** Every locale the app serves. */
	locales: readonly TLocale[];
	/** Adds a locale prefix to a locale-agnostic path, from the consuming app's generated Paraglide runtime. */
	localizeHref: (path: string, options: { locale: TLocale }) => string;
	/** The (possibly locale-prefixed) path to build the switcher links from. */
	path: string;
};

/**
 * Builds one link per configured locale, pointing at the equivalent page in that locale. Each app's
 * Paraglide runtime is generated per-app (different message catalogs), so the localize/deLocalize
 * functions are passed in rather than imported here.
 */
export function getLocaleLinks<TLocale extends string>({
	currentLocale,
	deLocalizeHref,
	locales,
	localizeHref,
	path,
}: LocaleLinksOptions<TLocale>): LocaleLink<TLocale>[] {
	const basePath = deLocalizeHref(path);
	return locales.map((locale) => ({
		active: locale === currentLocale,
		href: localizeHref(basePath, { locale }),
		locale,
	}));
}
