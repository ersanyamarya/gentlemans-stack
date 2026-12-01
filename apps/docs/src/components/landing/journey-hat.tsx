import { HatObject } from "./hat-object";

/**
 * Where the hat lands at the end of the page. An empty box: the hat's own box is laid over it, so its size sets the hat's
 * scale and its position sets where the hat sits.
 */
export const HatStop = ({ className }: { className: string }) => (
	<span aria-hidden="true" className={`pointer-events-none absolute ${className}`} data-hat-stop />
);

/** Box of HatObject at scale 1. */
const BOX = 240;

/**
 * The landing page's hat. It rests on the hero card, which is also where it stays without motion, and turns toward the
 * pointer and tips its brim over links and buttons. When the footer wordmark comes into view, use-landing-motion drops it
 * onto the g (HatStop). It sits above the content because it lands on it, and never takes pointer events.
 */
export const JourneyHat = ({ className, size }: { className: string; size: number }) => (
	<div aria-hidden="true" className={`pointer-events-none absolute z-20 ${className}`} style={{ height: size, width: size }}>
		<div className="absolute inset-0 origin-top-left" data-journey>
			<div data-journey-settle>
				<div data-journey-look>
					<HatObject scale={size / BOX} />
				</div>
			</div>
		</div>
	</div>
);
