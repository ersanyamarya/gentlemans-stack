import { LogoMark } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef } from "react";
import { LayerWalk } from "../components/landing/layer-walk";
import { RebrandDemo } from "../components/landing/rebrand-demo";
import { Terminal } from "../components/landing/terminal";
import { useLandingMotion } from "../components/landing/use-landing-motion";

const GITHUB = "https://github.com/ersanyamarya/gentlemans-stack";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const BUTTON = `inline-flex items-center rounded-lg px-5 py-2.5 font-medium transition-colors ${FOCUS}`;

const AREAS = [
	{
		detail: "Contract-first Hono and oRPC services over MongoDB, a generated OpenAPI spec, Redis cache, per-procedure rate limits.",
		key: "backend",
		page: "architecture",
	},
	{
		detail: "One IAM service on Better Auth: sessions, two-factor, passkeys, GitHub and Discord linking, account deletion.",
		key: "identity",
		page: "architecture",
	},
	{
		detail: "Workspaces, members, invitations, intent-based roles and an audit log with an Activity view.",
		key: "multi-tenancy",
		page: "architecture",
	},
	{
		detail: "A TanStack Start app on a shadcn/ui design system, with forms rendered from one Zod schema.",
		key: "web",
		page: "stack",
	},
	{ detail: "Flutter apps themed from the same design tokens as the web app.", key: "mobile", page: "adding-a-mobile-app" },
	{
		detail: "OpenTelemetry from the browser to Mongo, through a Collector into local Grafana.",
		key: "observability",
		page: "architecture",
	},
	{
		detail: "Nx generators for models, contracts, domains, services and apps, so new code is generated, not copied.",
		key: "generators",
		page: "adding-an-endpoint",
	},
	{ detail: "An AGENTS.md rulebook, repo skills for recurring tasks and a docs map.", key: "ai-native", page: "architecture" },
] as const;

const PRINCIPLES = [
	["contracts-first", "A service's public API is a contract before it is a handler."],
	["one-job-per-package", "Small packages are cheap for a person or an assistant to read."],
	["generate-dont-copy", "New models, services and apps come from Nx generators."],
	["build-the-minimum", "Every change starts with the question: does this need to exist?"],
	["boundaries-are-checked", "Only the IAM service reads the auth collections, and a script fails the build otherwise."],
	["factories-not-classes", "createX(deps) returns the methods. Dependencies are passed in as one named object."],
] as const;

const STATUS = [
	["package", "not published yet", "You clone it."],
	["cloud", "none required", "Google Cloud Run is an optional add-on."],
	["production", "not finished", "Email delivery, background jobs and billing are on the roadmap."],
] as const;

const QUICK_START = [
	{ text: `git clone ${GITHUB}.git` },
	{ text: "cd gentlemans-stack && pnpm install" },
	{ text: "cp .env.example .env" },
	{ text: "pnpm infra:up" },
	{ comment: true, text: "# then, one terminal each:" },
	{ text: "pnpm nx serve iam-service" },
	{ text: "pnpm nx serve todo-service" },
	{ text: "pnpm nx dev todo-ui" },
] as const;

const AI_COMMANDS = [
	{ text: "pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run" },
	{ text: "pnpm verify" },
	{ text: "node scripts/docs-lint.mjs" },
] as const;

const HEADLINE = "A SaaS starting point you can change safely, with or without an AI assistant.".split(" ");

const H2 = "text-balance font-bold text-3xl tracking-tight md:text-4xl";
const SECTION = "mx-auto w-full max-w-6xl px-6 py-20";

const HomePage = () => {
	const root = useRef<HTMLDivElement>(null);
	useLandingMotion(root);

	return (
		<div className="bg-background text-foreground" ref={root}>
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

			<main className="relative isolate">
				<section className="relative" data-hero>
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-0 top-0 -bottom-72 -z-10 overflow-hidden"
						data-hero-backdrop
					>
						<div className="absolute inset-0" data-hero-grid />
						<div className="-translate-1/2 absolute top-0 left-0 size-[34rem] rounded-full" data-hero-glow />
					</div>
					<div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 pt-14 pb-24 md:pt-20 lg:grid-cols-[1.1fr_1fr]">
						<div>
							<h1 className="max-w-3xl text-balance font-bold text-4xl leading-[1.05] tracking-tight md:text-6xl">
								{HEADLINE.map((word) => (
									<span key={word}>
										<span className="inline-block overflow-hidden align-bottom">
											<span className="inline-block" data-hero-word>
												{word}
											</span>
										</span>{" "}
									</span>
								))}
							</h1>
							<p className="mt-6 max-w-xl text-pretty text-lg text-muted-foreground md:text-xl" data-reveal>
								Web, mobile and APIs in one Nx monorepo. You clone it and build on top. Only a small Todo example ships, to generate
								from and diff against.
							</p>
							<div className="mt-8 flex flex-wrap gap-3" data-reveal>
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
						<Terminal lines={QUICK_START} title="quick start" typed />
					</div>
				</section>

				<section aria-labelledby="areas-heading" className={SECTION}>
					<h2 className={H2} id="areas-heading">
						What you get
					</h2>
					<ul
						className="relative mt-8 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
						data-signal-line
					>
						{AREAS.map((area) => (
							<li data-reveal key={area.key}>
								<Link
									className={`group grid items-baseline gap-1 px-5 py-4 transition-colors hover:bg-muted md:grid-cols-[11rem_1fr_auto] md:gap-6 ${FOCUS}`}
									params={{ _splat: area.page }}
									to="/docs/$"
								>
									<span className="font-medium font-mono text-sm">{area.key}</span>
									<span className="text-muted-foreground">{area.detail}</span>
									<span
										aria-hidden="true"
										className="hidden font-mono text-muted-foreground text-sm group-hover:text-primary md:inline"
									>
										docs →
									</span>
								</Link>
							</li>
						))}
					</ul>
				</section>

				<LayerWalk />
				<RebrandDemo />

				<section aria-labelledby="principles-heading" className={SECTION}>
					<h2 className={H2} id="principles-heading">
						Opinions, written down
					</h2>
					<p className="mt-3 max-w-2xl text-lg text-muted-foreground">
						One answer per choice, with the reason next to it. If you disagree, the reason tells you what to change.
					</p>
					<dl className="mt-8 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
						{PRINCIPLES.map(([slug, detail]) => (
							<div className="grid gap-1 px-5 py-4 md:grid-cols-[14rem_1fr] md:gap-6" data-reveal key={slug}>
								<dt className="font-medium font-mono text-sm">{slug}</dt>
								<dd className="text-muted-foreground">{detail}</dd>
							</div>
						))}
					</dl>
					<div className="mt-6 flex flex-wrap gap-6">
						<Link className={`font-medium underline underline-offset-4 ${FOCUS}`} params={{ _splat: "principles" }} to="/docs/$">
							Read the principles
						</Link>
						<Link className={`font-medium underline underline-offset-4 ${FOCUS}`} params={{ _splat: "stack" }} to="/docs/$">
							See why each library was chosen
						</Link>
					</div>
				</section>

				<section aria-labelledby="ai-heading" className="border-border border-y bg-muted/40">
					<div className={`${SECTION} grid gap-10 md:grid-cols-2 md:items-center`}>
						<div>
							<h2 className={H2} id="ai-heading">
								The docs are the assistant's rulebook
							</h2>
							<p className="mt-4 text-lg text-muted-foreground">
								<code className="font-mono text-base">AGENTS.md</code> is the file every AI coding tool reads, and these pages are
								the same Markdown files. Repo skills cover the recurring jobs: an endpoint, a form, repository tests, a Flutter
								page.
							</p>
						</div>
						<Terminal lines={AI_COMMANDS} title="the checks an assistant runs" />
					</div>
				</section>

				<section aria-labelledby="status-heading" className={SECTION}>
					<h2 className={H2} id="status-heading">
						What it is not
					</h2>
					<dl className="mt-8 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
						{STATUS.map(([key, value, note]) => (
							<div className="grid gap-1 px-5 py-4 md:grid-cols-[9rem_12rem_1fr] md:gap-6" data-reveal key={key}>
								<dt className="font-medium font-mono text-sm">{key}</dt>
								<dd className="font-mono text-primary text-sm">{value}</dd>
								<dd className="text-muted-foreground">{note}</dd>
							</div>
						))}
					</dl>
					<Link
						className={`mt-6 inline-block font-medium underline underline-offset-4 ${FOCUS}`}
						params={{ _splat: "backlog" }}
						to="/docs/$"
					>
						Read the roadmap
					</Link>
				</section>

				<section aria-labelledby="start-heading" className="border-border border-t bg-muted/40">
					<div className={SECTION}>
						<h2 className={`max-w-3xl ${H2}`} id="start-heading">
							Clone it, run it, then change it.
						</h2>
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
	);
};

export const Route = createFileRoute("/")({ component: HomePage });
