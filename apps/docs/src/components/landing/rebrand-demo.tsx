import { LogoMark } from "@gentlemans-stack/design-system";
import gsap from "gsap";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileGlyph } from "./glyphs";

const PALETTES = [
	{ accent: "#0A7A3C", ground: "#F3F7F4", name: "Terminal" },
	{ accent: "#C2410C", ground: "#EFEDE8", name: "Signal" },
	{ accent: "#1D4ED8", ground: "#E9EDF3", name: "Harbor" },
] as const;

type Palette = (typeof PALETTES)[number];

const TODOS = ["Write the contract", "Add the repository method", "Wire the handler"];

/** What `pnpm nx run design-tokens:generate` writes, in the order it logs them. `frame` names the sketch each file feeds. */
const OUTPUTS = [
	{ frame: "web", path: "ui-libs/design-system/src/styles/tokens.css" },
	{ frame: undefined, path: "docs/design-tokens.md" },
	{ frame: "email", path: "apps/email-templates/src/email-tokens.g.ts" },
	{ frame: "flutter", path: "apps/todo-mobile/lib/core/theme/app_tokens.g.dart" },
] as const;

/** The real brand mark, its band following the palette the frame is showing. */
const DemoMark = ({ className }: { className: string }) => (
	<LogoMark aria-hidden="true" className={className} style={{ "--logo-accent": "var(--demo-accent)" } as CSSProperties} />
);

const Swatch = ({ color }: { color: string }) => (
	<span
		aria-hidden="true"
		className="border-border mr-1.5 inline-block size-2.5 rounded-[3px] border align-[-1px]"
		style={{ background: color }}
	/>
);

/** One line of the editor: a gutter with the real line number in tokens.json and a diff sign, then the code. */
const CodeLine = ({ children, kind, number }: { children: ReactNode; kind?: "added" | "removed"; number?: number }) => (
	<span
		className={`grid grid-cols-[2.25rem_1rem_1fr] pr-4 ${
			kind === "added" ? "bg-[color-mix(in_oklab,var(--diff-accent,var(--demo-accent))_14%,transparent)]" : ""
		} ${kind === "removed" ? "bg-muted/70 text-muted-foreground" : ""}`}
	>
		<span aria-hidden="true" className="text-muted-foreground pr-2 text-right select-none">
			{number ?? ""}
		</span>
		<span aria-hidden="true" className="text-muted-foreground select-none">
			{kind === "added" ? "+" : ""}
			{kind === "removed" ? "-" : ""}
		</span>
		<span className="whitespace-pre">
			{kind ? <span className="sr-only">{kind === "added" ? "Added: " : "Removed: "}</span> : null}
			{children}
		</span>
	</span>
);

const ValueLines = ({ field, from, number, to }: { field: string; from?: string; number: number; to: string }) =>
	from && from !== to ? (
		<>
			<CodeLine kind="removed">
				{`      "${field}": `}
				<Swatch color={from} />
				{`"${from}",`}
			</CodeLine>
			<CodeLine kind="added" number={number}>
				{`      "${field}": `}
				<Swatch color={to} />
				{`"${to}",`}
			</CodeLine>
		</>
	) : (
		<CodeLine number={number}>
			{`      "${field}": `}
			<Swatch color={to} />
			{`"${to}",`}
		</CodeLine>
	);

/** Re-theme the sketches in the order the generator writes their files, lighting each output line as it lands. */
const playRebrand = (root: HTMLElement, palette: Palette, reduce: boolean) => {
	const timeline = gsap.timeline({ defaults: { ease: "expo.out" } });
	timeline.to(document.documentElement, { "--hat-accent": palette.accent, duration: reduce ? 0 : 0.45 }, 0);
	timeline.to(root, { "--diff-accent": palette.accent, duration: reduce ? 0 : 0.3 }, 0);
	const lines = gsap.utils.toArray<HTMLElement>("[data-output]", root);
	if (reduce) {
		timeline.to(root.querySelectorAll("[data-frame]"), {
			"--demo-accent": palette.accent,
			"--demo-ground": palette.ground,
			duration: 0,
		});
		return timeline;
	}
	timeline.set(lines, { opacity: 0.35 }, 0);
	lines.forEach((line, i) => {
		const at = 0.2 + i * 0.16;
		timeline.to(line, { duration: 0.3, opacity: 1 }, at);
		const frame = root.querySelector(`[data-frame="${line.dataset.output}"]`);
		if (frame) {
			timeline.to(frame, { "--demo-accent": palette.accent, "--demo-ground": palette.ground, duration: 0.5 }, at);
		}
	});
	return timeline;
};

export const RebrandDemo = () => {
	const [state, setState] = useState<{ index: number; previous?: number }>({ index: 0 });
	const palette = PALETTES[state.index] ?? PALETTES[0];
	const previous = state.previous === undefined ? undefined : PALETTES[state.previous];
	const bench = useRef<HTMLDivElement>(null);
	const select = useCallback((event: MouseEvent<HTMLButtonElement>) => {
		const next = Number(event.currentTarget.dataset.index);
		setState((current) => (current.index === next ? current : { index: next, previous: current.index }));
	}, []);

	useEffect(() => {
		if (state.previous === undefined || !bench.current) {
			return;
		}
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const timeline = playRebrand(bench.current, palette, reduce);
		return () => {
			timeline.kill();
			gsap.set(bench.current?.querySelectorAll("[data-output]") ?? [], { clearProps: "opacity" });
		};
	}, [palette, state.previous]);

	return (
		<section aria-labelledby="rebrand-heading" className="border-border bg-muted/40 border-y" data-rebrand>
			<div className="mx-auto w-full max-w-6xl px-6 py-24">
				<div className="max-w-2xl">
					<h2 className="text-3xl font-bold tracking-tight text-balance md:text-4xl" id="rebrand-heading">
						Edit one file. Web, Flutter and email follow.
					</h2>
					<p className="text-muted-foreground mt-4 text-lg text-pretty">
						<code className="font-mono text-base">tokens.json</code> generates the web theme, every Flutter app's theme and the
						email colors, and <code className="font-mono text-base">mark.svg</code> becomes the logo, the favicons and the app
						icons. Pick a palette to see one change land in all three. The frames are simplified sketches, not screenshots.
					</p>
				</div>

				<div className="border-border bg-card mt-10 overflow-hidden rounded-xl border shadow-lg" data-frames ref={bench}>
					<div className="border-border bg-muted/60 flex flex-wrap items-center justify-between gap-3 border-b px-3 py-2">
						<span className="text-muted-foreground flex items-center gap-2 px-1 font-mono text-xs">
							<FileGlyph />
							tokens.json
						</span>
						<fieldset className="border-border bg-background m-0 flex min-w-0 flex-wrap items-center gap-1 rounded-lg border p-0.5">
							<legend className="sr-only">Palette</legend>
							{PALETTES.map((item, i) => (
								<button
									aria-pressed={i === state.index}
									className="text-muted-foreground hover:text-foreground focus-visible:outline-ring aria-pressed:bg-card aria-pressed:text-foreground inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:shadow-xs"
									data-index={i}
									key={item.name}
									onClick={select}
									type="button"
								>
									<span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: item.accent }} />
									{item.name}
								</button>
							))}
						</fieldset>
					</div>

					<div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
						<div className="border-border flex min-w-0 flex-col border-b lg:border-r lg:border-b-0">
							<p className="border-border text-muted-foreground border-b px-4 py-2 font-mono text-xs">
								ui-libs/design-tokens/src/tokens.json
							</p>
							<pre className="overflow-x-auto py-3 font-mono text-[13px] leading-6">
								<code className="block min-w-max">
									<CodeLine number={3}>{`  "color": {`}</CodeLine>
									<CodeLine number={4}>{`    "light": {`}</CodeLine>
									<ValueLines field="accent" from={previous?.accent} number={5} to={palette.accent} />
									<ValueLines field="background" from={previous?.ground} number={6} to={palette.ground} />
									<CodeLine number={7}>
										{`      "border": `}
										<Swatch color="#D8D4CC" />
										{`"#D8D4CC",`}
									</CodeLine>
									<CodeLine>{"      ..."}</CodeLine>
								</code>
							</pre>
							<div className="border-border bg-muted/40 mt-auto border-t px-4 py-3 font-mono text-xs leading-6">
								<p>
									<span aria-hidden="true" className="text-primary select-none">
										{"$ "}
									</span>
									pnpm nx run design-tokens:generate
								</p>
								<ul className="text-muted-foreground">
									{OUTPUTS.map((output) => (
										<li className="break-all" data-output={output.frame ?? "doc"} key={output.path}>
											wrote <span className="text-foreground">{output.path}</span>
										</li>
									))}
								</ul>
							</div>
						</div>

						<div className="grid min-w-0 content-start gap-4 p-4 sm:grid-cols-[1fr_0.75fr] sm:p-5">
							<figure
								className="border-border m-0 rounded-lg border p-4 sm:col-span-2"
								data-frame="web"
								style={{ background: "var(--demo-ground)" }}
							>
								<figcaption className="mb-3 text-sm text-[#4F4B44]">Web, from todo-ui</figcaption>
								<div className="rounded-lg border border-[#D8D4CC] bg-white p-4 text-[#1B1A18]">
									<div className="mb-3 flex items-center justify-between">
										<span className="flex items-center gap-2 font-semibold">
											<DemoMark className="size-5" />
											Todos
										</span>
										<span
											className="rounded-md px-3 py-1 text-sm font-medium text-white"
											style={{ background: "var(--demo-accent)" }}
										>
											New todo
										</span>
									</div>
									<ul className="space-y-2 text-sm">
										{TODOS.map((todo) => (
											<li className="flex items-center gap-2" key={todo}>
												<span
													className="size-4 rounded border"
													style={
														todo === TODOS[0]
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

							<figure
								className="border-border m-0 rounded-lg border p-4"
								data-frame="email"
								style={{ background: "var(--demo-ground)" }}
							>
								<figcaption className="mb-3 text-sm text-[#4F4B44]">Email, the welcome template</figcaption>
								<div className="rounded-lg border border-[#D8D4CC] bg-white p-4 text-sm text-[#1B1A18]">
									<DemoMark className="mb-3 size-6" />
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

							<figure
								className="border-border m-0 rounded-lg border p-4"
								data-frame="flutter"
								style={{ background: "var(--demo-ground)" }}
							>
								<figcaption className="mb-3 text-sm text-[#4F4B44]">Flutter, todo-mobile</figcaption>
								<div className="mx-auto w-32 rounded-2xl border border-[#D8D4CC] bg-white p-3 text-[#1B1A18]">
									<div className="mb-2 flex items-center gap-2 text-sm font-semibold">
										<span className="grid size-6 place-items-center rounded-md border border-[#D8D4CC]">
											<DemoMark className="size-4" />
										</span>
										Todos
									</div>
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
						</div>
					</div>
					<p aria-live="polite" className="sr-only">
						{state.previous === undefined ? "" : `${palette.name}: accent ${palette.accent}, background ${palette.ground}.`}
					</p>
				</div>
			</div>
		</section>
	);
};
