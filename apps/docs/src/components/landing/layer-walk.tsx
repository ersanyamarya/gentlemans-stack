import { FolderGlyph, PackageGlyph } from "./glyphs";
import { HatObject } from "./hat-object";

const LAYERS = [
	{
		imports: "Imports nothing else in the repo.",
		name: "Models",
		packages: ["todo-model", "workspace-model", "audit-model", "app-error-model"],
		path: "models/",
		summary:
			"Zod schemas for the data that crosses a boundary. They carry no UI hints, so a server, a browser and Flutter can all use them.",
	},
	{
		imports: "Imports models and other foundation packages, never a service or an app.",
		name: "Libs and connectors",
		packages: ["contract-kit", "rate-limit", "observability", "auth", "mongodb-connector", "redis-connector"],
		path: "libs/  connectors/",
		summary: "The machinery every service shares, and one isolated adapter per piece of infrastructure.",
	},
	{
		imports: "Contracts import models and contract-kit. Domains import models and foundation libs.",
		name: "Contracts and domains",
		packages: ["todo-contracts", "workspace-contracts", "todo-domain", "workspace-domain", "audit-domain"],
		path: "contracts/  domains/",
		summary: "A contract is a service's public API. A domain is a Mongoose schema plus a repository, with no knowledge of HTTP.",
	},
	{
		imports: "Wires the layers below it together. Nothing imports it.",
		name: "Services and apps",
		packages: ["iam-service", "todo-service", "todo-ui", "todo-mobile"],
		path: "services/  apps/",
		summary: "The composition roots. They wire contracts, domains and connectors into something that runs.",
	},
] as const;

/** The arrow between two layer panels points up: each layer imports the ones listed above it. CSS draws it on scroll. */
const ImportArrow = () => (
	<span
		aria-hidden="true"
		className="absolute bottom-full left-6 hidden h-14 items-center gap-2 font-mono text-muted-foreground text-xs md:flex"
		data-import-arrow
	>
		<svg
			aria-hidden="true"
			className="h-14 w-3 text-primary"
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeWidth={1.5}
			viewBox="0 0 12 56"
		>
			<path d="M6 54V4" pathLength={1} />
			<path d="M1.5 8.5L6 4l4.5 4.5" pathLength={1} />
		</svg>
		imports
	</span>
);

export const LayerWalk = () => (
	<section aria-labelledby="layers-heading" className="mx-auto w-full max-w-6xl px-6 py-24" data-layer-walk>
		<div className="max-w-2xl">
			<h2 className="text-balance font-bold text-3xl tracking-tight md:text-4xl" id="layers-heading">
				Four layers, and dependencies point one way
			</h2>
			<p className="mt-4 text-pretty text-lg text-muted-foreground">
				A change lands in the layer it belongs to, so an assistant or a new teammate knows where to look and what to leave alone.
			</p>
		</div>
		<div className="relative mt-14 pl-8 md:pl-12">
			<div aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-px bg-border">
				<div className="h-full w-full origin-top bg-primary" data-layer-rail />
			</div>
			<div className="absolute top-0 -left-5 z-10 hidden md:block" data-layer-rider>
				<HatObject scale={0.2} />
			</div>
			<ol className="flex flex-col gap-14">
				{LAYERS.map((layer, i) => (
					<li className="relative grid gap-5 md:grid-cols-[1fr_1.15fr] md:gap-12" data-layer key={layer.name}>
						<span
							aria-hidden="true"
							className="absolute top-2 -left-[2.4rem] size-3 rounded-full border border-border bg-background md:-left-[3.4rem]"
							data-layer-dot
						/>
						<div className="md:pt-1">
							<p className="font-mono text-muted-foreground text-sm">{layer.path}</p>
							<h3 className="mt-1 font-semibold text-2xl tracking-tight">{layer.name}</h3>
							<p className="mt-2 text-pretty text-muted-foreground">{layer.summary}</p>
						</div>
						<div className="relative flex flex-col overflow-visible rounded-xl border border-border bg-card shadow-md">
							{i > 0 && <ImportArrow />}
							<div className="flex min-h-10 items-center justify-between gap-3 rounded-t-xl border-border border-b bg-muted/60 px-4 py-2 font-mono text-muted-foreground text-xs">
								<span className="flex min-w-0 items-center gap-2">
									<FolderGlyph />
									<span className="truncate whitespace-pre">{layer.path}</span>
								</span>
							</div>
							<ul className="grid gap-x-4 px-2 py-2 lg:grid-cols-2">
								{layer.packages.map((name) => (
									<li className="flex items-center gap-2.5 rounded-md px-2 py-1.5 font-mono text-sm" key={name}>
										<PackageGlyph className="text-muted-foreground" />
										{name}
									</li>
								))}
							</ul>
							<p className="mt-auto rounded-b-xl border-border border-t px-4 py-2.5 text-foreground text-sm">{layer.imports}</p>
						</div>
					</li>
				))}
			</ol>
		</div>
	</section>
);
