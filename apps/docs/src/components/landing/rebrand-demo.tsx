import gsap from "gsap";
import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";

const PALETTES = [
	{ accent: "#C2410C", ground: "#EFEDE8", name: "Signal" },
	{ accent: "#1D4ED8", ground: "#E9EDF3", name: "Harbor" },
	{ accent: "#15803D", ground: "#E8EEE9", name: "Forest" },
] as const;

const TODOS = ["Write the contract", "Add the repository method", "Wire the handler"];

export const RebrandDemo = () => {
	const [index, setIndex] = useState(0);
	const palette = PALETTES[index] ?? PALETTES[0];
	const frames = useRef<HTMLDivElement>(null);
	const select = useCallback((event: MouseEvent<HTMLButtonElement>) => {
		setIndex(Number(event.currentTarget.dataset.index));
	}, []);
	const first = useRef(true);

	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const hat = gsap.to(document.documentElement, {
			"--hat-accent": palette.accent,
			duration: reduce ? 0 : 0.45,
			ease: "power3.out",
		});
		const tween = gsap.to(frames.current, {
			"--demo-accent": palette.accent,
			"--demo-ground": palette.ground,
			duration: reduce ? 0 : 0.45,
			ease: "power3.out",
		});
		return () => {
			tween.kill();
			hat.kill();
		};
	}, [palette]);

	return (
		<section aria-labelledby="rebrand-heading" className="border-border border-y bg-muted/40" data-rebrand>
			<div className="mx-auto w-full max-w-6xl px-6 py-20">
				<div className="max-w-2xl">
					<h2 className="text-balance font-bold text-3xl tracking-tight md:text-4xl" id="rebrand-heading">
						Edit one file. Web, Flutter and email follow.
					</h2>
					<p className="mt-4 text-lg text-muted-foreground">
						<code className="font-mono text-base">tokens.json</code> generates the web theme, every Flutter app's theme and the
						email colors. Pick a palette to see one change land in all three. The frames are simplified sketches, not screenshots.
					</p>
				</div>

				<fieldset className="m-0 mt-10 flex min-w-0 flex-wrap items-center gap-3 border-0 p-0">
					<legend className="sr-only">Palette</legend>
					{PALETTES.map((item, i) => (
						<button
							aria-pressed={i === index}
							className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 font-medium text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 aria-pressed:border-foreground"
							data-index={i}
							key={item.name}
							onClick={select}
							type="button"
						>
							<span aria-hidden="true" className="size-3 rounded-full" style={{ background: item.accent }} />
							{item.name}
						</button>
					))}
				</fieldset>

				<figure className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
					<figcaption className="border-border border-b bg-muted/60 px-4 py-2 font-mono text-muted-foreground text-xs">
						ui-libs/design-tokens/src/tokens.json
					</figcaption>
					<pre aria-live="polite" className="overflow-x-auto p-4 font-mono text-sm leading-7">
						<code>
							{`"color": {\n  "light": {\n`}
							<span className="-mx-4 block bg-primary/10 px-4">{`    "accent": "${palette.accent}",`}</span>
							{`    "background": "${palette.ground}",\n    ...\n  }\n}`}
						</code>
					</pre>
				</figure>

				<div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_0.6fr_1fr]" data-frames ref={frames}>
					<figure className="rounded-xl border border-border p-4" style={{ background: "var(--demo-ground)" }}>
						<figcaption className="mb-3 text-[#4F4B44] text-sm">Web, from todo-ui</figcaption>
						<div className="rounded-lg border border-border bg-white p-4 text-[#1B1A18]">
							<div className="mb-3 flex items-center justify-between">
								<span className="font-semibold">Todos</span>
								<span className="rounded-md px-3 py-1 font-medium text-sm text-white" style={{ background: "var(--demo-accent)" }}>
									New todo
								</span>
							</div>
							<ul className="space-y-2 text-sm">
								{TODOS.map((todo, i) => (
									<li className="flex items-center gap-2" key={todo}>
										<span
											className="size-4 rounded border"
											style={
												i === 0
													? { background: "var(--demo-accent)", borderColor: "var(--demo-accent)" }
													: { borderColor: "#CFCAC0" }
											}
										/>
										{todo}
									</li>
								))}
							</ul>
						</div>
					</figure>

					<figure className="rounded-xl border border-border p-4" style={{ background: "var(--demo-ground)" }}>
						<figcaption className="mb-3 text-[#4F4B44] text-sm">Flutter, todo-mobile</figcaption>
						<div className="mx-auto w-32 rounded-2xl border border-border bg-white p-3 text-[#1B1A18]">
							<div className="mb-2 font-semibold text-sm">Todos</div>
							<div className="mb-2 h-1.5 w-3/4 rounded-full bg-[#E6E3DD]" />
							<div className="mb-4 h-1.5 w-1/2 rounded-full bg-[#E6E3DD]" />
							<div
								className="ml-auto grid size-9 place-items-center rounded-full text-white"
								style={{ background: "var(--demo-accent)" }}
							>
								+
							</div>
						</div>
					</figure>

					<figure className="rounded-xl border border-border p-4" style={{ background: "var(--demo-ground)" }}>
						<figcaption className="mb-3 text-[#4F4B44] text-sm">Email, the welcome template</figcaption>
						<div className="rounded-lg border border-border bg-white p-4 text-[#1B1A18] text-sm">
							<p className="mb-3 font-semibold">Welcome aboard</p>
							<p className="mb-4 text-[#66625A]">Your workspace is ready.</p>
							<span
								className="inline-block rounded-md px-3 py-1.5 font-medium text-white"
								style={{ background: "var(--demo-accent)" }}
							>
								Open workspace
							</span>
						</div>
					</figure>
				</div>
			</div>
		</section>
	);
};
