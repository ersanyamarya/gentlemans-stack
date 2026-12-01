import type { CSSProperties } from "react";

/**
 * The logo as a solid object, built from stacks of thin discs so it is a stack from every angle. Pure CSS 3D. Dimensions are
 * in px at `scale` 1, and `y` runs downward from the hat's center. GSAP (use-landing-motion) turns and tilts it on scroll;
 * without that it keeps its resting pose, the logo's own tilt.
 */
type Part = { color: string; height: number; radius: number; top: number };

const INK = "var(--foreground)";
const TOP = "color-mix(in oklab, var(--foreground), var(--background) 24%)";
const BAND = "var(--hat-accent, var(--primary))";
const STEP = 2;

const PARTS = {
	band: { color: BAND, height: 19, radius: 50, top: -3.5 },
	brim: { color: INK, height: 22, radius: 91, top: 21.5 },
	crown: { color: INK, height: 91, radius: 48, top: -70 },
} satisfies Record<string, Part>;

const discs = (part: Part, name: string, scale: number) => {
	const count = Math.max(2, Math.round((part.height * scale) / STEP));
	const radius = part.radius * scale;
	return Array.from({ length: count + 1 }, (_, i) => {
		const y = (part.top + (i * part.height) / count) * scale;
		const style: CSSProperties = {
			background: name !== "band" && i === 0 ? TOP : part.color,
			borderRadius: "50%",
			height: radius * 2,
			left: "50%",
			marginLeft: -radius,
			marginTop: -radius,
			position: "absolute",
			top: "50%",
			transform: `translateY(${y}px) rotateX(90deg)`,
			width: radius * 2,
		};
		return <div key={`${name}-${y}`} style={style} />;
	});
};

type HatObjectProps = { className?: string; scale?: number; shadow?: boolean; variant: "hero" | "rail" };

export const HatObject = ({ className, scale = 1, shadow = false, variant }: HatObjectProps) => {
	const box = 240 * scale;
	return (
		<div
			aria-hidden="true"
			className={`pointer-events-none ${className ?? ""}`}
			data-hat={variant}
			style={{ height: box, width: box }}
		>
			<div className="relative size-full" style={{ perspective: 900 * scale + 300 }}>
				{shadow ? (
					<div
						className="absolute left-1/2 rounded-[50%] bg-foreground/20 blur-xl"
						data-hat-shadow
						style={{ bottom: box * 0.04, height: box * 0.1, marginLeft: -box * 0.3, width: box * 0.6 }}
					/>
				) : null}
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
							{discs(PARTS.brim, "brim", scale)}
							{discs(PARTS.crown, "crown", scale)}
							{discs(PARTS.band, "band", scale)}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
