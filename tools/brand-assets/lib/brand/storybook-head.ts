/**
 * The tags Storybook's manager page gets from `.storybook/manager-head.html`: the token font faces, and the description,
 * canonical link and link-preview (Open Graph and X card) tags. The page title is not here: Storybook writes its own `<title>`
 * first, from the `title` entry in `.storybook/main.ts`, and a browser reads only the first. The `url` and `image` must be absolute, because
 * a link preview reads them from outside the site; the fonts use relative paths, so the page also works under a subpath.
 */
import { z } from "zod";

export const storybookOptions = z.strictObject({
	/** A sentence for search results and link previews. */
	description: z.string().min(1).optional(),
	dir: z.string().min(1),
	/** The absolute URL of a share image, 1200 x 630. */
	image: z.url().optional(),
	/** The absolute public address of the Storybook, with a trailing slash. */
	url: z.url().optional(),
});
export type StorybookOptions = z.infer<typeof storybookOptions>;

const escapeHtml = (text: string): string =>
	text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export type Face = {
	readonly family: string;
	readonly file: string;
	readonly style?: "italic" | "normal";
	/** A number, or a range such as `"400 800"` for a variable font. */
	readonly weight: number | string;
};

/** manager-head.html: a `<style>` with the font faces, then the meta and link tags. */
export const storybookHead = ({
	faces,
	name,
	options,
}: {
	readonly faces: readonly Face[];
	readonly name: string;
	readonly options: StorybookOptions;
}): string => {
	const css = faces
		.map(
			({ family, file, style, weight }) =>
				`@font-face{font-family:"${family}";${style === "italic" ? "font-style:italic;" : ""}font-weight:${weight};src:url(./fonts/${file}) format("woff2")}`
		)
		.join("\n");
	const meta = (attribute: "name" | "property", key: string, value: string | undefined): readonly string[] =>
		value ? [`<meta ${attribute}="${key}" content="${escapeHtml(value)}">`] : [];
	const { description, image, url } = options;
	const tags = [
		...meta("name", "description", description),
		...(url ? [`<link rel="canonical" href="${escapeHtml(url)}">`] : []),
		...meta("property", "og:type", "website"),
		...meta("property", "og:site_name", name),
		...meta("property", "og:title", `${name} Storybook`),
		...meta("property", "og:description", description),
		...meta("property", "og:url", url),
		...meta("property", "og:image", image),
		...meta("name", "twitter:card", image ? "summary_large_image" : "summary"),
		...meta("name", "twitter:title", `${name} Storybook`),
		...meta("name", "twitter:description", description),
		...meta("name", "twitter:image", image),
	];
	return `<style>\n${css}\n</style>\n${tags.join("\n")}\n`;
};
