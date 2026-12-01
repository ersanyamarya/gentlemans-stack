import type { SVGProps } from "react";

/**
 * The stack's mark: a low top hat cocked to the left, so beside the wordmark it reads as the g wearing it. The crown and brim take the text color and the band takes the primary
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
		<g transform="translate(48 55) rotate(-28)">
			<rect height="24" rx="3" width="42" x="-21" y="-32" />
			<rect fill="var(--primary)" height="6" width="42" x="-21" y="-19" />
			<rect height="8" rx="4" width="84" x="-42" y="-4" />
		</g>
	</svg>
);
