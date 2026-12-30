/** The site's public address. Canonical links and Open Graph URLs start from it; scripts/write-sitemap.mjs and public/robots.txt repeat it. */
export const SITE_URL = "https://gentlemans-stack.sanyamarya.com";
export const SITE_NAME = "Gentleman's Stack";
/** The design system's Storybook, copied into the site by the docs workflow. It is outside this app, so links to it use the full address. */
export const STORYBOOK_URL = `${SITE_URL}/storybook/`;
export const GITHUB_URL = "https://github.com/ersanyamarya/gentlemans-stack";
export const SITE_DESCRIPTION =
	"A SaaS foundation for teams that build with AI: web and APIs in one Nx monorepo, with sign-in, an admin portal, workspaces and written rules that assistants follow. Mobile is coming.";
export const AUTHOR = { name: "Sanyam Arya", url: "https://sanyamarya.com" };
export const DESIGNER = { name: "Nisha Kumari", url: "https://www.nishakumari.art/" };

/** Rendered by `pnpm nx run brand-assets:docs-card`. */
const OG_IMAGE = {
	alt: "Gentleman's Stack: Good manners for AI-native code. Vibing with values.",
	height: "630",
	url: `${SITE_URL}/og-image.png`,
	width: "1200",
};

/**
 * Head tags for one page: title, description, canonical link, and the Open Graph and X card tags that link previews read.
 * `path` is the page's path from the site root, starting with a slash. The URL ends in a slash, because GitHub Pages serves
 * each page as `<path>/index.html` and redirects the bare path there.
 */
export const pageHead = ({ description, path, title }: { description: string; path: string; title: string }) => {
	const url = `${SITE_URL}${path.endsWith("/") ? path : `${path}/`}`;
	return {
		links: [{ href: url, rel: "canonical" }],
		meta: [
			{ title },
			{ content: description, name: "description" },
			{ content: title, property: "og:title" },
			{ content: description, property: "og:description" },
			{ content: url, property: "og:url" },
			{ content: path === "/" ? "website" : "article", property: "og:type" },
			{ content: SITE_NAME, property: "og:site_name" },
			{ content: OG_IMAGE.url, property: "og:image" },
			{ content: OG_IMAGE.width, property: "og:image:width" },
			{ content: OG_IMAGE.height, property: "og:image:height" },
			{ content: OG_IMAGE.alt, property: "og:image:alt" },
			{ content: "summary_large_image", name: "twitter:card" },
			{ content: title, name: "twitter:title" },
			{ content: description, name: "twitter:description" },
			{ content: OG_IMAGE.url, name: "twitter:image" },
			{ content: OG_IMAGE.alt, name: "twitter:image:alt" },
		],
	};
};
