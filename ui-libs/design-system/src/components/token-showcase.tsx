import tokens from "@gentlemans-stack/design-tokens/tokens.json";
import { cn } from "../lib/utils";

const { border, color, font, motion, radius } = tokens;

const colorNames = Object.keys(color.light) as (keyof typeof color.light)[];

const Swatch = ({ hex, label }: { hex: string; label: string }) => (
	<div className="flex items-center gap-2">
		<span
			aria-hidden
			className="size-8 shrink-0 rounded-md border"
			style={{ backgroundColor: hex, backgroundImage: "linear-gradient(45deg, #8884 25%, transparent 25% 75%, #8884 75%)" }}
		>
			<span className="block size-full rounded-md" style={{ backgroundColor: hex }} />
		</span>
		<span className="flex flex-col leading-tight">
			<span className="text-muted-foreground text-xs">{label}</span>
			<code className="text-xs">{hex}</code>
		</span>
	</div>
);

/** Renders `ui-libs/design-tokens/src/tokens.json` so the theme can be reviewed without opening a design tool. */
export const TokenShowcase = ({ className }: { className?: string }) => (
	<div className={cn("flex flex-col gap-10", className)}>
		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-lg">Colors</h2>
			<ul className="grid gap-3 sm:grid-cols-2">
				{colorNames.map((name) => (
					<li className="flex flex-col gap-2 rounded-lg border bg-card p-3" key={name}>
						<code className="font-medium text-sm">{name}</code>
						<div className="flex flex-wrap gap-4">
							<Swatch hex={color.light[name]} label="Light" />
							<Swatch hex={color.dark[name]} label="Dark" />
						</div>
					</li>
				))}
			</ul>
		</section>

		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-lg">Status</h2>
			<div className="grid gap-3 sm:grid-cols-2">
				<p className="rounded-lg bg-destructive-container p-3 text-destructive-container-foreground text-sm">Danger container</p>
				<p className="rounded-lg bg-info-container p-3 text-info-container-foreground text-sm">Info container</p>
				<p className="rounded-lg bg-success-container p-3 text-sm text-success-container-foreground">Success container</p>
				<p className="rounded-lg bg-warning-container p-3 text-sm text-warning-container-foreground">Warning container</p>
				<p className="rounded-lg bg-destructive p-3 text-destructive-foreground text-sm">Danger</p>
				<p className="rounded-lg bg-info p-3 text-info-foreground text-sm">Info</p>
				<p className="rounded-lg bg-success p-3 text-sm text-success-foreground">Success</p>
				<p className="rounded-lg bg-warning p-3 text-sm text-warning-foreground">Warning</p>
			</div>
		</section>

		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-lg">Radius and border</h2>
			<div className="flex flex-wrap gap-6">
				{(["control", "card"] as const).map((name) => (
					<div className="flex flex-col items-start gap-2" key={name}>
						<div className="size-20 border bg-card" style={{ borderRadius: radius[name], borderWidth: border.width }} />
						<code className="text-xs">
							{name} · {radius[name]}px
						</code>
					</div>
				))}
			</div>
		</section>

		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-lg">Type</h2>
			<p className="text-muted-foreground text-sm">
				{font.sans.family}, weights {font.sans.files.map((f) => f.weight).join(" / ")}
			</p>
			{font.sans.files.map((f) => (
				<p className="text-2xl" key={f.file} style={{ fontWeight: f.weight }}>
					The quick brown fox · {f.weight}
				</p>
			))}
		</section>

		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-lg">Motion</h2>
			<code className="text-sm">
				{motion.durationMs}ms · cubic-bezier({motion.easing.join(", ")})
			</code>
		</section>
	</div>
);
