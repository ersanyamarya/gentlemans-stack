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

			const hero = scope.querySelector<HTMLElement>("[data-hat=hero]");
			if (hero) {
				const parts = {
					float: hero.querySelector("[data-hat-float]"),
					shadow: hero.querySelector("[data-hat-shadow]"),
					spin: hero.querySelector("[data-hat-spin]"),
					tilt: hero.querySelector("[data-hat-tilt]"),
				};
				const leave = { end: "bottom top", scrub: 0.8, start: "top 20%", trigger: hero };
				gsap.fromTo(parts.spin, { rotationY: -28 }, { ease: "none", rotationY: 200, scrollTrigger: leave });
				gsap.fromTo(parts.tilt, { rotationX: -24 }, { ease: "none", rotationX: -8, scrollTrigger: leave });
				gsap.to(parts.float, { duration: 3, ease: "sine.inOut", repeat: -1, y: -8, yoyo: true });
				gsap.to(parts.shadow, { duration: 3, ease: "sine.inOut", opacity: 0.55, repeat: -1, scaleX: 0.88, yoyo: true });
			}

			const rider = scope.querySelector<HTMLElement>("[data-hat=rail]");
			if (rider && walk) {
				const stage = { end: "bottom 60%", scrub: 0.6, start: "top 60%", trigger: walk };
				const spin = rider.querySelector("[data-hat-spin]");
				const travel = () => (walk.querySelector<HTMLElement>("[data-layer]:last-child")?.offsetTop ?? 0) - 16;
				gsap.fromTo(rider, { y: 0 }, { ease: "none", scrollTrigger: stage, y: travel });
				gsap.fromTo(spin, { rotationY: -28 }, { ease: "none", rotationY: 332, scrollTrigger: stage });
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
