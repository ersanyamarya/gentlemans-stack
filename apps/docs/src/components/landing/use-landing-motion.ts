import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { RefObject } from "react";
import { useEffect } from "react";
import { hatGreeting, hatLanding } from "./journey-motion";

/** The headline rises word by word, then the quick start types itself out, one command at a time. */
const heroIntro = (scope: HTMLElement) => {
	const words = scope.querySelectorAll("[data-hero-word]");
	const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
	timeline.to(words, { duration: 0.7, stagger: 0.05, y: 0 }, 0.1);
	timeline.to("[data-hero] [data-reveal]", { duration: 0.6, opacity: 1, stagger: 0.12, y: 0 }, 0.5);

	const lines = gsap.utils.toArray<HTMLElement>("[data-terminal=typed] [data-type-line]", scope);
	const cursor = document.createElement("span");
	cursor.dataset.cursor = "";
	const originals: [HTMLElement, string][] = [];
	let at = 0.9;
	for (const line of lines) {
		const target = line.querySelector<HTMLElement>("[data-type-text]");
		const text = target?.textContent ?? "";
		const typing = { n: 0 };
		timeline.set(line, { visibility: "visible" }, at);
		timeline.call(() => line.append(cursor), [], at);
		if (target) {
			originals.push([target, text]);
			target.textContent = "";
			timeline.to(
				typing,
				{
					duration: Math.min(0.7, text.length * 0.014),
					ease: "none",
					n: text.length,
					onUpdate: () => {
						target.textContent = text.slice(0, Math.round(typing.n));
					},
					roundProps: "n",
				},
				at
			);
		}
		at += Math.min(0.7, text.length * 0.014) + 0.18;
	}

	return () => {
		timeline.kill();
		cursor.remove();
		for (const [target, text] of originals) {
			target.textContent = text;
		}
	};
};

/** Rows of the dev-tool tables slide in a few at a time as they scroll into view. */
const revealRows = (scope: HTMLElement) => {
	const rows = gsap.utils.toArray<HTMLElement>("[data-reveal]", scope).filter((row) => !row.closest("[data-hero]"));
	ScrollTrigger.batch(rows, {
		once: true,
		onEnter: (batch) => gsap.to(batch, { duration: 0.5, ease: "power3.out", opacity: 1, stagger: 0.07, y: 0 }),
		start: "top 90%",
	});
};

/**
 * The hand-off from the hero to "What you get": the grid and glow drift down against the scroll and dissolve as the table comes up, and a
 * signal line draws across the table's top edge as it arrives.
 */
const heroHandoff = (scope: HTMLElement) => {
	const hero = scope.querySelector<HTMLElement>("[data-hero]");
	const backdrop = scope.querySelector<HTMLElement>("[data-hero-backdrop]");
	if (hero && backdrop) {
		gsap.fromTo(
			backdrop,
			{ opacity: 1, y: 0 },
			{ ease: "none", opacity: 0, scrollTrigger: { end: "bottom 15%", scrub: true, start: "top top", trigger: hero }, y: 120 }
		);
	}

	const line = scope.querySelector<HTMLElement>("[data-signal-line]");
	if (line) {
		gsap.fromTo(
			line,
			{ "--draw": 0 },
			{ "--draw": 1, duration: 1.1, ease: "expo.out", scrollTrigger: { once: true, start: "top 85%", trigger: line } }
		);
	}
};

/**
 * "What you get": one highlight glides between palette rows. Keyboard focus moves it everywhere; the pointer moves it only on fine
 * pointers. Rows are measured with offsetTop, which ignores the reveal's transform.
 */
const areaGlide = (scope: HTMLElement, finePointer: boolean) => {
	const box = scope.querySelector<HTMLElement>("[data-glide]");
	const highlight = box?.querySelector<HTMLElement>("[data-glide-highlight]");
	if (!(box && highlight)) {
		return;
	}
	const moveY = gsap.quickTo(highlight, "y", { duration: 0.45, ease: "expo.out" });
	const resize = gsap.quickTo(highlight, "height", { duration: 0.45, ease: "expo.out" });
	let shown = false;
	const show = (target: EventTarget | null) => {
		const row = target instanceof Element ? target.closest<HTMLElement>("li") : null;
		if (!(row && box.contains(row))) {
			return;
		}
		if (!shown) {
			gsap.set(highlight, { height: row.offsetHeight, y: row.offsetTop });
		}
		moveY(row.offsetTop);
		resize(row.offsetHeight);
		gsap.to(highlight, { autoAlpha: 1, duration: 0.2, overwrite: "auto" });
		shown = true;
	};
	const hide = () => {
		if (box.contains(document.activeElement)) {
			return;
		}
		gsap.to(highlight, { autoAlpha: 0, duration: 0.3, overwrite: "auto" });
		shown = false;
	};
	const onOver = (event: PointerEvent) => show(event.target);
	const onFocus = (event: FocusEvent) => show(event.target);
	const onBlur = (event: FocusEvent) => {
		if (!box.contains(event.relatedTarget as Node | null)) {
			gsap.to(highlight, { autoAlpha: 0, duration: 0.3, overwrite: "auto" });
			shown = false;
		}
	};
	box.dataset.glideOn = "";
	box.addEventListener("focusin", onFocus);
	box.addEventListener("focusout", onBlur);
	if (finePointer) {
		box.addEventListener("pointerover", onOver);
		box.addEventListener("pointerleave", hide);
	}
	return () => {
		delete box.dataset.glideOn;
		box.removeEventListener("focusin", onFocus);
		box.removeEventListener("focusout", onBlur);
		box.removeEventListener("pointerover", onOver);
		box.removeEventListener("pointerleave", hide);
		gsap.set(highlight, { clearProps: "all" });
	};
};

/** The assistant panel: a highlight steps through the files once, top to bottom, as if they were being opened, then fades. */
const assistantRead = (scope: HTMLElement) => {
	const box = scope.querySelector<HTMLElement>("[data-read]");
	const highlight = box?.querySelector<HTMLElement>("[data-read-highlight]");
	const rows = box ? gsap.utils.toArray<HTMLElement>("li", box) : [];
	const [first] = rows;
	if (!(box && highlight && first)) {
		return;
	}
	const timeline = gsap.timeline({
		defaults: { duration: 0.35, ease: "expo.out" },
		scrollTrigger: { once: true, start: "top 70%", trigger: box },
	});
	timeline.set(highlight, { height: first.offsetHeight, y: first.offsetTop });
	timeline.to(highlight, { autoAlpha: 1, duration: 0.2 });
	for (const row of rows.slice(1)) {
		timeline.to(highlight, { height: () => row.offsetHeight, y: () => row.offsetTop }, "+=0.22");
	}
	timeline.to(highlight, { autoAlpha: 0, duration: 0.5 }, "+=0.3");
};

/** A soft glow follows the pointer across the hero. Fine pointers only. */
const heroGlow = (scope: HTMLElement) => {
	const hero = scope.querySelector<HTMLElement>("[data-hero]");
	const glow = scope.querySelector<HTMLElement>("[data-hero-glow]");
	if (!(hero && glow)) {
		return;
	}
	const moveX = gsap.quickTo(glow, "x", { duration: 0.6, ease: "power3.out" });
	const moveY = gsap.quickTo(glow, "y", { duration: 0.6, ease: "power3.out" });
	const onMove = (event: PointerEvent) => {
		const box = hero.getBoundingClientRect();
		moveX(event.clientX - box.left);
		moveY(event.clientY - box.top);
		gsap.to(glow, { duration: 0.4, opacity: 1, overwrite: "auto" });
	};
	const onLeave = () => gsap.to(glow, { duration: 0.6, opacity: 0 });
	hero.addEventListener("pointermove", onMove);
	hero.addEventListener("pointerleave", onLeave);
	return () => {
		hero.removeEventListener("pointermove", onMove);
		hero.removeEventListener("pointerleave", onLeave);
	};
};

export const useLandingMotion = (root: RefObject<HTMLElement | null>) => {
	useEffect(() => {
		gsap.registerPlugin(ScrollTrigger);
		const media = gsap.matchMedia();

		media.add("(prefers-reduced-motion: no-preference)", () => {
			const scope = root.current;
			if (!scope) {
				return;
			}
			const stopHero = heroIntro(scope);
			heroHandoff(scope);
			revealRows(scope);
			const stopGlide = areaGlide(scope, window.matchMedia("(pointer: fine)").matches);
			assistantRead(scope);
			const stopJourney = hatLanding(scope);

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

			const rider = scope.querySelector<HTMLElement>("[data-layer-rider]");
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
				stopHero();
				stopGlide?.();
				stopJourney?.();
				gsap.set("[data-read-highlight]", { clearProps: "all" });
				gsap.set("[data-layer-dot]", { clearProps: "all" });
				gsap.set("[data-reveal], [data-hero-word], [data-type-line]", { clearProps: "all" });
			};
		});

		media.add("(prefers-reduced-motion: no-preference) and (pointer: fine)", () => {
			const scope = root.current;
			if (!scope) {
				return;
			}
			const stopGlow = heroGlow(scope);
			const stopGreeting = hatGreeting(scope);
			return () => {
				stopGlow?.();
				stopGreeting?.();
			};
		});

		document.fonts?.ready.then(() => ScrollTrigger.refresh());

		return () => media.revert();
	}, [root]);
};
