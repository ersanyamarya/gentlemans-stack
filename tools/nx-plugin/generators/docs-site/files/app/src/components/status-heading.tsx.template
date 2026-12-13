import defaultMdxComponents from "fumadocs-ui/mdx";
import type { ComponentProps, ReactNode } from "react";

const MARKER = /\s*\((?<badge>built|planned|not started)\)\s*$/u;

const BADGE_CLASS: Record<string, string> = {
	built: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
	"not started": "border-fd-border text-fd-muted-foreground",
	planned: "border-amber-500/40 text-amber-600 dark:text-amber-400",
};

/** Splits a trailing `(built)`, `(planned)` or `(not started)` off a heading's last text child. */
const splitMarker = (children: ReactNode) => {
	const items = Array.isArray(children) ? children : [children];
	const last = items.at(-1);
	if (typeof last !== "string") {
		return { badge: undefined, children };
	}
	const badge = MARKER.exec(last)?.[1];
	return badge ? { badge, children: [...items.slice(0, -1), last.replace(MARKER, "")] } : { badge: undefined, children };
};

const withBadge = (Tag: "h2" | "h3") => {
	const Base = defaultMdxComponents[Tag] as (props: ComponentProps<typeof Tag>) => ReactNode;
	const StatusHeading = (props: ComponentProps<typeof Tag>) => {
		const { badge, children } = splitMarker(props.children);
		return (
			<Base {...props}>
				{children}
				{badge ? (
					<span
						className={`ml-3 inline-block translate-y-[-0.15em] rounded-full border px-2 py-0.5 align-middle font-mono text-xs font-normal ${BADGE_CLASS[badge]}`}
					>
						{badge}
					</span>
				) : null}
			</Base>
		);
	};
	return StatusHeading;
};

/** MDX components for the docs pages: the Fumadocs set, with status badges on `(built)`-style headings. */
export const docsMdxComponents = { ...defaultMdxComponents, h2: withBadge("h2"), h3: withBadge("h3") };

/** Shown above a page whose frontmatter says `status: draft`. */
export const DraftNotice = () => (
	<p className="bg-fd-card text-fd-muted-foreground mb-6 rounded-lg border border-amber-500/40 px-4 py-3 text-sm">
		<strong className="text-fd-foreground font-semibold">Draft.</strong> This page is not verified yet and may be out of date.
	</p>
);
