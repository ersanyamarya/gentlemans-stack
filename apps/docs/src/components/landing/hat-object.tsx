import type { CSSProperties } from "react";

/**
 * The logo as a solid object: the crown, band and brim are stacks of thin discs, so it reads as a stack from every angle.
 * Pure CSS 3D. Sizes are in px and `y` runs downward from the hat's center. GSAP (use-landing-motion) spins and tilts it as
 * the page scrolls; without that, it stays in its resting pose.
 */
type Part = { color: string; height: number; radius: number; step: number; top: number };

const INK = "var(--foreground)";
const TOP = "color-mix(in oklab, var(--foreground), var(--background) 22%)";
const BAND = "var(--hat-accent, var(--primary))";

const PARTS: readonly Part[] = [
	{ color: INK, height: 91, radius: 48, step: 3, top: -70 },
	{ color: BAND, height: 19, radius: 50, step: 3, top: -3.5 },
	{ color: INK, height: 22, radius: 91, step: 3, top: 21.5 },
];

const discStyle = (radius: number, y: number, background: string): CSSProperties => ({
	background,
	borderRadius: "50%",
	boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--background) 40%, transparent)",
	height: radius * 2,
	left: "50%",
	marginLeft: -radius,
	marginTop: -radius,
	position: "absolute",
	top: "50%",
	transform: `translateY(${y}px) rotateX(90deg)`,
	width: radius * 2,
});

const discs = ({ color, height, radius, step, top }: Part, key: string) => {
	const count = Math.max(2, Math.round(height / step));
	return Array.from({ length: count + 1 }, (_, i) => {
		const y = top + (i * height) / count;
		const lit = key !== "band" && i === 0;
		return <div key={`${key}-${y}`} style={discStyle(radius, y, lit ? TOP : color)} />;
	});
};

export const HatObject = () => (
	<div aria-hidden="true" className="pointer-events-none hidden w-56 justify-center lg:flex" data-hat-rail>
		<div style={{ height: 240, perspective: 900, width: 220 }}>
			<div className="relative size-full" data-hat-float style={{ transformStyle: "preserve-3d" }}>
				<div
					className="relative size-full"
					data-hat-tilt
					style={{ transform: "rotateX(-24deg) rotateZ(-16deg)", transformStyle: "preserve-3d" }}
				>
					<div
						className="relative size-full"
						data-hat-spin
						style={{ transform: "rotateY(-28deg)", transformStyle: "preserve-3d", willChange: "transform" }}
					>
						{discs(PARTS[2] as Part, "brim")}
						{discs(PARTS[0] as Part, "crown")}
						{discs(PARTS[1] as Part, "band")}
					</div>
				</div>
			</div>
		</div>
	</div>
);
