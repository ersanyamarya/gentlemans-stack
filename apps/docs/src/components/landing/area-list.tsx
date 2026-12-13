import { Link } from "@tanstack/react-router";
import { ArrowGlyph, SearchGlyph } from "./glyphs";

type Area = { detail: string; key: string; page: string };

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring";

/**
 * "What you get" as a command palette: one row per area, each opening the docs page that explains it. With motion allowed, one
 * shared highlight glides between rows under the pointer and keyboard focus (use-landing-motion); without it each row has its own
 * hover background.
 */
export const AreaList = ({ areas }: { areas: readonly Area[] }) => (
	<div className="border-border bg-card relative mt-8 overflow-hidden rounded-xl border shadow-md" data-signal-line>
		<div className="border-border bg-muted/60 text-muted-foreground flex min-h-11 items-center justify-between gap-3 border-b px-4 py-2 font-mono text-xs">
			<span className="flex items-center gap-2">
				<SearchGlyph />
				README.md
			</span>
			<span>{areas.length} areas</span>
		</div>
		<div className="relative p-1.5" data-glide>
			<div
				aria-hidden="true"
				className="bg-muted pointer-events-none invisible absolute inset-x-1.5 top-0 rounded-lg opacity-0"
				data-glide-highlight
			/>
			<ul>
				{areas.map((area) => (
					<li className="relative" data-reveal key={area.key}>
						<Link
							className={`group hover:bg-muted grid items-baseline gap-1 rounded-lg px-4 py-3.5 transition-colors md:grid-cols-[11rem_1fr_auto] md:gap-6 ${FOCUS}`}
							data-glide-row
							params={{ _splat: area.page }}
							to="/docs/$"
						>
							<span className="flex items-center gap-2.5 font-mono text-sm font-medium">
								<span
									aria-hidden="true"
									className="bg-border group-hover:bg-primary group-focus-visible:bg-primary size-1.5 rounded-full transition-colors"
								/>
								{area.key}
							</span>
							<span className="text-muted-foreground text-pretty">{area.detail}</span>
							<span
								aria-hidden="true"
								className="text-muted-foreground group-hover:text-foreground group-focus-visible:text-foreground hidden items-center gap-1.5 font-mono text-xs transition-colors md:inline-flex"
							>
								/docs/{area.page}
								<ArrowGlyph className="size-3.5 transition-transform group-hover:translate-x-0.5" />
							</span>
						</Link>
					</li>
				))}
			</ul>
		</div>
	</div>
);
