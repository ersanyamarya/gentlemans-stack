import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** Where the landing stop sits relative to the hat's home, and the scale that fits the hat to it. */
const place = (origin: HTMLElement, stop: HTMLElement) => {
	const home = origin.getBoundingClientRect();
	const box = stop.getBoundingClientRect();
	return { scale: box.width / home.width, x: box.left - home.left, y: box.top - home.top };
};

/**
 * The hat rests on the hero card until the footer wordmark comes into view. Then it drops in from above the viewport,
 * turning once, and lands on the g with a small squash and settle. Scrolling back up lifts it off again, faster than it
 * came, and sends it home to the hero. The jumps to and from the start of the drop happen while the hero is out of view.
 * Built at the moment it plays, so it always targets the current layout; a resize while it sits on the g moves it along.
 */
export const hatLanding = (scope: HTMLElement): (() => void) | undefined => {
	const hat = scope.querySelector<HTMLElement>("[data-journey]");
	const origin = hat?.parentElement;
	const settle = hat?.querySelector<HTMLElement>("[data-journey-settle]");
	const spin = hat?.querySelector<HTMLElement>("[data-hat-spin]");
	const stop = scope.querySelector<HTMLElement>("[data-hat-stop]");
	if (!(hat && origin && settle && spin && stop)) {
		return;
	}
	const rest = Number(gsap.getProperty(spin, "rotationY"));
	let flight: gsap.core.Timeline | undefined;
	let landed = false;

	const home = () => {
		landed = false;
		gsap.set(hat, { scale: 1, x: 0, y: 0 });
		gsap.set(spin, { rotationY: rest });
		gsap.set(settle, { clearProps: "transform" });
	};

	const land = () => {
		flight?.kill();
		landed = true;
		const { scale, x, y } = place(origin, stop);
		flight = gsap
			.timeline({ onReverseComplete: home })
			.set(hat, { scale, x: x - 140 * scale, y: y - window.innerHeight * 0.7 })
			.set(spin, { rotationY: rest - 360 })
			.set(settle, { rotation: -20, transformOrigin: "50% 75%" })
			.to(hat, { duration: 0.7, ease: "power2.in", y }, 0)
			.to(hat, { duration: 0.7, ease: "sine.out", x }, 0)
			.to(spin, { duration: 0.85, ease: "power3.out", rotationY: rest }, 0)
			.to(settle, { duration: 0.7, ease: "sine.inOut", rotation: 6 }, 0)
			.to(settle, { duration: 0.1, ease: "power2.out", rotation: 0, scaleX: 1.08, scaleY: 0.84 }, 0.7)
			.to(settle, { duration: 0.55, ease: "back.out(2.6)", scaleX: 1, scaleY: 1 }, 0.8);
	};

	const lift = () => {
		landed = false;
		flight?.timeScale(1.7).reverse();
	};

	const trigger = ScrollTrigger.create({
		onEnter: land,
		onLeaveBack: lift,
		onRefresh: () => {
			if (landed && !flight?.isActive()) {
				gsap.set(hat, place(origin, stop));
			}
		},
		start: "top 85%",
		trigger: stop.parentElement ?? stop,
	});

	return () => {
		trigger.kill();
		flight?.kill();
		gsap.set([hat, settle, spin], { clearProps: "transform" });
	};
};

/**
 * With a mouse, the hat turns a little toward the pointer, and tips its brim while the pointer is over a link or a button.
 */
export const hatGreeting = (scope: HTMLElement): (() => void) | undefined => {
	const look = scope.querySelector<HTMLElement>("[data-journey-look]");
	const tip = look?.querySelector<HTMLElement>("[data-hat-float]");
	if (!(look && tip)) {
		return;
	}
	const smooth = { duration: 0.8, ease: "power3.out" };
	const turnX = gsap.quickTo(look, "rotationX", smooth);
	const turnY = gsap.quickTo(look, "rotationY", smooth);
	let tipped = false;

	const onMove = (event: PointerEvent) => {
		const box = look.getBoundingClientRect();
		const dx = gsap.utils.clamp(-1, 1, (event.clientX - (box.left + box.width / 2)) / (window.innerWidth / 2));
		const dy = gsap.utils.clamp(-1, 1, (event.clientY - (box.top + box.height / 2)) / (window.innerHeight / 2));
		turnY(dx * 28);
		turnX(-dy * 16);
		const over = event.target instanceof Element && event.target.closest("a, button") !== null;
		if (over !== tipped) {
			tipped = over;
			gsap.to(tip, {
				duration: over ? 0.35 : 0.5,
				ease: over ? "back.out(2)" : "power3.out",
				overwrite: true,
				rotationX: over ? -26 : 0,
				y: over ? -10 : 0,
			});
		}
	};

	window.addEventListener("pointermove", onMove, { passive: true });
	return () => {
		window.removeEventListener("pointermove", onMove);
		gsap.set([look, tip], { clearProps: "transform" });
	};
};
