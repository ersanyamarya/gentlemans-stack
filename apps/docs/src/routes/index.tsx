import { LogoMark } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef } from "react";
import { HatObject } from "../components/landing/hat-object";
import { LayerWalk } from "../components/landing/layer-walk";
import { RebrandDemo } from "../components/landing/rebrand-demo";
import { useLandingMotion } from "../components/landing/use-landing-motion";

const GITHUB = "https://github.com/ersanyamarya/gentlemans-stack";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const BUTTON = `inline-flex items-center rounded-lg px-5 py-2.5 font-medium transition-colors ${FOCUS}`;

const AREAS = [
	{
		detail: "Contract-first Hono and oRPC services over MongoDB, a generated OpenAPI spec, Redis cache, per-procedure rate limits.",
		name: "Backend",
		page: "architecture",
	},
	{
		detail: "One IAM service on Better Auth: sessions, two-factor, passkeys, GitHub and Discord linking, account deletion.",
		name: "Identity",
		page: "architecture",
	},
	{
		detail: "Workspaces, members, invitations, intent-based roles and an audit log with an Activity view.",
		name: "Multi-tenancy",
		page: "architecture",
	},
	{
		detail: "A TanStack Start app on a shadcn/ui design system, with forms rendered from one Zod schema.",
		name: "Web",
		page: "stack",
	},
	{ detail: "Flutter apps themed from the same design tokens as the web app.", name: "Mobile", page: "adding-a-mobile-app" },
	{
		detail: "OpenTelemetry from the browser to Mongo, through a Collector into local Grafana.",
		name: "Observability",
		page: "architecture",
	},
	{
		detail: "Nx generators for models, contracts, domains, services and apps, so new code is generated, not copied.",
		name: "Generators",
		page: "adding-an-endpoint",
	},
	{ detail: "An AGENTS.md rulebook, repo skills for recurring tasks and a docs map.", name: "AI-native", page: "architecture" },
] as const;

const PRINCIPLES = [
	["Contracts first", "A service's public API is a contract before it is a handler."],
	["One job per package", "Small packages are cheap for a person or an assistant to read."],
	["Generate, don't copy", "New models, services and apps come from Nx generators."],
	["Build the minimum", "Every change starts with the question: does this need to exist?"],
	["Boundaries are checked", "Only the IAM service reads the auth collections, and a script fails the build otherwise."],
	["Factories, not classes", "createX(deps) returns the methods. Dependencies are passed in as one named object."],
] as const;

const HomePage = () => {
	const root = useRef<HTMLDivElement>(null);
	useLandingMotion(root);

	return (
		<div className="bg-background text-foreground" ref={root}>
			<div className="pointer-events-none fixed inset-y-0 right-0 z-10 hidden items-center lg:flex">
				<HatObject />
			</div>
			<div className="lg:pr-56">
				<header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
					<span className="flex items-center gap-2 font-semibold tracking-tight">
						<LogoMark className="size-7" />
						gentlemans-stack
					</span>
					<nav aria-label="Primary" className="flex items-center gap-6 text-sm">
						<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: "architecture" }} to="/docs/$">
							Docs
						</Link>
						<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: "backlog" }} to="/docs/$">
							Roadmap
						</Link>
						<a className={`rounded-sm hover:underline ${FOCUS}`} href={GITHUB}>
							GitHub
						</a>
					</nav>
				</header>

				<main>
					<section className="mx-auto w-full max-w-6xl px-6 pt-20 pb-24 md:pt-32">
						<h1 className="max-w-4xl text-balance font-bold text-4xl leading-[1.05] tracking-tight md:text-6xl lg:text-7xl">
							A SaaS starting point you can change safely, with or without an AI assistant.
						</h1>
						<p className="mt-6 max-w-2xl text-pretty text-lg text-muted-foreground md:text-xl">
							Web, mobile and APIs in one Nx monorepo. You clone it and build on top. Only a small Todo example ships, to generate
							from and diff against.
						</p>
						<div className="mt-10 flex flex-wrap gap-3">
							<Link
								className={`${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`}
								params={{ _splat: "architecture" }}
								to="/docs/$"
							>
								Read the docs
							</Link>
							<a className={`${BUTTON} border border-border bg-card hover:bg-muted`} href={GITHUB}>
								View on GitHub
							</a>
						</div>
					</section>

					<section aria-labelledby="areas-heading" className="mx-auto w-full max-w-6xl px-6 pb-24">
						<h2 className="font-bold text-3xl tracking-tight md:text-5xl" id="areas-heading">
							What you get
						</h2>
						<dl className="mt-10 grid border-border border-t md:grid-cols-2 md:gap-x-12">
							{AREAS.map((area) => (
								<div className="border-border border-b py-5" key={area.name}>
									<dt className="font-semibold">
										<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: area.page }} to="/docs/$">
											{area.name}
										</Link>
									</dt>
									<dd className="mt-1 text-muted-foreground">{area.detail}</dd>
								</div>
							))}
						</dl>
					</section>

					<LayerWalk />
					<RebrandDemo />

					<section aria-labelledby="principles-heading" className="mx-auto w-full max-w-6xl px-6 py-16">
						<h2 className="font-bold text-3xl tracking-tight md:text-5xl" id="principles-heading">
							Opinions, written down
						</h2>
						<p className="mt-4 max-w-2xl text-lg text-muted-foreground">
							One answer per choice, with the reason next to it. If you disagree, the reason tells you what to change.
						</p>
						<ul className="mt-10 grid gap-x-12 gap-y-6 md:grid-cols-2">
							{PRINCIPLES.map(([title, detail]) => (
								<li key={title}>
									<h3 className="font-semibold">{title}</h3>
									<p className="mt-1 text-muted-foreground">{detail}</p>
								</li>
							))}
						</ul>
						<div className="mt-10 flex flex-wrap gap-6">
							<Link className={`font-medium underline underline-offset-4 ${FOCUS}`} params={{ _splat: "principles" }} to="/docs/$">
								Read the principles
							</Link>
							<Link className={`font-medium underline underline-offset-4 ${FOCUS}`} params={{ _splat: "stack" }} to="/docs/$">
								See why each library was chosen
							</Link>
						</div>
					</section>

					<section aria-labelledby="ai-heading" className="border-border border-y bg-muted/40">
						<div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-24 md:grid-cols-2">
							<div>
								<h2 className="text-balance font-bold text-3xl tracking-tight md:text-5xl" id="ai-heading">
									The docs are the assistant's rulebook
								</h2>
								<p className="mt-4 text-lg text-muted-foreground">
									<code className="font-mono text-base">AGENTS.md</code> is the file every AI coding tool reads, and these pages are
									the same Markdown files. Repo skills cover the recurring jobs: an endpoint, a form, repository tests, a Flutter
									page.
								</p>
							</div>
							<pre className="self-center whitespace-pre-wrap break-words rounded-xl border border-border bg-card p-5 font-mono text-sm shadow-sm">
								<code>
									{"pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run\npnpm verify\nnode scripts/docs-lint.mjs"}
								</code>
							</pre>
						</div>
					</section>

					<section aria-labelledby="status-heading" className="mx-auto w-full max-w-6xl px-6 py-24">
						<h2 className="font-bold text-3xl tracking-tight md:text-5xl" id="status-heading">
							What it is not
						</h2>
						<ul className="mt-8 max-w-2xl space-y-3 text-lg text-muted-foreground">
							<li>Not a published package yet. You clone it.</li>
							<li>Not tied to a cloud. Google Cloud Run is an optional add-on.</li>
							<li>Not finished for production. Email delivery, background jobs and billing are still on the roadmap.</li>
						</ul>
						<Link
							className={`mt-8 inline-block font-medium underline underline-offset-4 ${FOCUS}`}
							params={{ _splat: "backlog" }}
							to="/docs/$"
						>
							Read the roadmap
						</Link>
					</section>

					<section aria-labelledby="start-heading" className="border-border border-t bg-muted/40">
						<div className="mx-auto w-full max-w-6xl px-6 py-24">
							<h2 className="max-w-3xl text-balance font-bold text-3xl tracking-tight md:text-5xl" id="start-heading">
								Clone it, run it, then change it.
							</h2>
							<pre className="mt-8 max-w-3xl whitespace-pre-wrap break-words rounded-xl border border-border bg-card p-5 font-mono text-sm shadow-sm">
								<code>{`git clone ${GITHUB}.git\ncd gentlemans-stack && pnpm install`}</code>
							</pre>
							<div className="mt-8 flex flex-wrap gap-3">
								<Link
									className={`${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`}
									params={{ _splat: "architecture" }}
									to="/docs/$"
								>
									Read the docs
								</Link>
								<a className={`${BUTTON} border border-border bg-card hover:bg-muted`} href={GITHUB}>
									View on GitHub
								</a>
							</div>
						</div>
					</section>
				</main>

				<footer className="border-border border-t">
					<div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-muted-foreground text-sm">
						<span>gentlemans-stack. License not chosen yet.</span>
						<nav aria-label="Footer" className="flex gap-6">
							<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: "architecture" }} to="/docs/$">
								Docs
							</Link>
							<a className={`rounded-sm hover:underline ${FOCUS}`} href={GITHUB}>
								Source on GitHub
							</a>
						</nav>
					</div>
				</footer>
			</div>
		</div>
	);
};

export const Route = createFileRoute("/")({ component: HomePage });
