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

			const spin = scope.querySelector<HTMLElement>("[data-hat-spin]");
			const tilt = scope.querySelector<HTMLElement>("[data-hat-tilt]");
			const float = scope.querySelector<HTMLElement>("[data-hat-float]");
			const page = { end: "bottom bottom", scrub: 0.9, start: "top top", trigger: document.body };

			if (spin && tilt && float) {
				gsap.fromTo(spin, { rotationY: -28 }, { ease: "none", rotationY: 612, scrollTrigger: page });
				gsap.fromTo(
					tilt,
					{ rotationX: -24, rotationZ: -16 },
					{
						ease: "none",
						keyframes: [
							{ rotationX: -36, rotationZ: -8 },
							{ rotationX: -14, rotationZ: -22 },
							{ rotationX: -28, rotationZ: -16 },
						],
						scrollTrigger: page,
					}
				);
				gsap.to(float, { duration: 2.6, ease: "sine.inOut", repeat: -1, y: -10, yoyo: true });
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
