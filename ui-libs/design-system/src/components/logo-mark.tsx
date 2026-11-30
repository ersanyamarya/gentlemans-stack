import type { SVGProps } from "react";

/**
 * The stack's mark: a top hat tilted to the left. The crown and brim take the text color and the band takes the primary
 * color, so a token rebrand recolors it. Decorative by default; pass `title` to name it for assistive technology.
 */
export const LogoMark = ({ title, ...props }: SVGProps<SVGSVGElement> & { title?: string }) => (
	<svg
		aria-hidden={title ? undefined : true}
		aria-label={title}
		fill="currentColor"
		height="1em"
		role={title ? "img" : undefined}
		viewBox="0 0 96 96"
		width="1em"
		xmlns="http://www.w3.org/2000/svg"
		{...props}
	>
		{title ? <title>{title}</title> : null}
		<g transform="rotate(-18 48 48)">
			<rect height="38" rx="3" width="40" x="28" y="16" />
			<rect fill="var(--primary)" height="8" width="40" x="28" y="40" />
			<rect height="9" rx="4.5" width="76" x="10" y="58" />
		</g>
	</svg>
);
