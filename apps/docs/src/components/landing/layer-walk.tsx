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

export const LayerWalk = () => (
	<section aria-labelledby="layers-heading" className="mx-auto w-full max-w-6xl px-6 py-20" data-layer-walk>
		<div className="max-w-2xl">
			<h2 className="text-balance font-bold text-3xl tracking-tight md:text-4xl" id="layers-heading">
				Four layers, and dependencies point one way
			</h2>
			<p className="mt-4 text-lg text-muted-foreground">
				A change lands in the layer it belongs to, so an assistant or a new teammate knows where to look and what to leave alone.
			</p>
		</div>
		<div className="relative mt-14 pl-8 md:pl-12">
			<div aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-px bg-border">
				<div className="h-full w-full origin-top bg-primary" data-layer-rail />
			</div>
			<HatObject className="absolute top-0 -left-5 z-10 hidden md:block" scale={0.2} />
			<ol className="flex flex-col gap-14">
				{LAYERS.map((layer) => (
					<li className="relative grid gap-4 md:grid-cols-[1fr_1.2fr] md:gap-12" data-layer key={layer.name}>
						<span
							aria-hidden="true"
							className="absolute top-2 -left-[2.4rem] size-3 rounded-full border border-border bg-background md:-left-[3.4rem]"
							data-layer-dot
						/>
						<div>
							<p className="font-mono text-muted-foreground text-sm">{layer.path}</p>
							<h3 className="mt-1 font-semibold text-2xl tracking-tight">{layer.name}</h3>
							<p className="mt-2 text-muted-foreground">{layer.summary}</p>
							<p className="mt-3 text-foreground text-sm">{layer.imports}</p>
						</div>
						<ul className="flex flex-wrap content-start gap-2">
							{layer.packages.map((name) => (
								<li className="rounded-md border border-border bg-card px-3 py-1.5 font-mono text-sm shadow-xs" key={name}>
									{name}
								</li>
							))}
						</ul>
					</li>
				))}
			</ol>
		</div>
	</section>
);
