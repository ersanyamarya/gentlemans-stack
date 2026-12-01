import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

gsap.registerPlugin(ScrollToPlugin);

const TARGET = "#start";

/**
 * Glide from the hero to the command blocks. Reduced motion jumps instead of gliding. The address gets `#start` so the spot can be
 * shared.
 */
export const goToStart = () => {
	const target = document.querySelector<HTMLElement>(TARGET);
	if (!target) {
		return;
	}
	const done = () => history.replaceState(null, "", TARGET);

	if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
		target.scrollIntoView({ behavior: "instant", block: "start" });
		done();
		return;
	}
	gsap.to(window, { duration: 0.9, ease: "power3.inOut", onComplete: done, scrollTo: { autoKill: true, offsetY: 24, y: target } });
};
