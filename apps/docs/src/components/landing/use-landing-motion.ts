import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type RefObject, useEffect } from "react";

/**
 * The layer walk is the page's one authored moment: a rail fills as the reader scrolls, and each layer's marker lights up as it passes the middle of
 * the viewport. Everything is fully visible until this runs, and it never runs under reduced motion.
 */
export const useLandingMotion = (root: RefObject<HTMLElement | null>) => {
	useEffect(() => {
		gsap.registerPlugin(ScrollTrigger);
		const media = gsap.matchMedia();

		media.add("(prefers-reduced-motion: no-preference)", () => {
			const scope = root.current;
			if (!scope) {
				return;
			}
			const rail = scope.querySelector<HTMLElement>("[data-layer-rail]");
			const walk = scope.querySelector<HTMLElement>("[data-layer-walk]");
			const layers = gsap.utils.toArray<HTMLElement>("[data-layer]", scope);

			if (rail && walk) {
				gsap.fromTo(
					rail,
					{ scaleY: 0 },
					{ ease: "none", scaleY: 1, scrollTrigger: { end: "bottom 60%", scrub: 0.4, start: "top 60%", trigger: walk } }
				);
			}

			for (const layer of layers) {
				const dot = layer.querySelector<HTMLElement>("[data-layer-dot]");
				gsap.fromTo(
					dot,
					{ backgroundColor: "transparent", scale: 1 },
					{
						backgroundColor: "var(--primary)",
						borderColor: "var(--primary)",
						duration: 0.4,
						ease: "power3.out",
						scale: 1.4,
						scrollTrigger: { start: "top 65%", toggleActions: "play none none reverse", trigger: layer },
					}
				);
			}

			return () => {
				gsap.set("[data-layer-dot]", { clearProps: "all" });
			};
		});

		document.fonts?.ready.then(() => ScrollTrigger.refresh());

		return () => media.revert();
	}, [root]);
};
