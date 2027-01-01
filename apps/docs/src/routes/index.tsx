import { LogoMark } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ThemeSwitch } from "fumadocs-ui/layouts/shared/slots/theme-switch";
import { useRef } from "react";
import { CookieSettingsButton } from "../components/cookie-consent";
import { AreaList } from "../components/landing/area-list";
import { FileGlyph, FolderGlyph } from "../components/landing/glyphs";
import { HeroStart } from "../components/landing/hero-start";
import { HatStop, JourneyHat } from "../components/landing/journey-hat";
import { LayerWalk } from "../components/landing/layer-walk";
import { Panel } from "../components/landing/panel";
import { QuickStart } from "../components/landing/quick-start";
import { RebrandDemo } from "../components/landing/rebrand-demo";
import { Terminal } from "../components/landing/terminal";
import { useLandingMotion } from "../components/landing/use-landing-motion";
import { AUTHOR, DESIGNER, GITHUB_URL, pageHead, SITE_DESCRIPTION, SITE_NAME, SITE_URL, STORYBOOK_URL } from "../lib/seo";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const BUTTON = `inline-flex items-center rounded-lg px-5 py-2.5 font-medium transition-colors ${FOCUS}`;

const AREAS = [
	{
		detail:
			"Contract-first Hono and oRPC services over MongoDB, a generated OpenAPI spec, Redis cache, per-procedure rate limits and security headers.",
		key: "backend",
		page: "request-lifecycle",
	},
	{
		detail:
			"One IAM service on Better Auth: sessions, two-factor, passkeys, GitHub and Discord linking, account deletion. A build check keeps every other service out of its data.",
		key: "identity",
		page: "identity",
	},
	{
		detail: "An admin portal to create users, change roles, ban, impersonate, set passwords, manage sessions and remove accounts.",
		key: "admin",
		page: "identity",
	},
	{
		detail:
			"Soft tenancy through workspaces: members, invitations, intent-based roles and an audit log, in one shared database. Want teams or tenants instead? Ask your assistant to rename them, and the repo's rules show it every place to change.",
		key: "workspaces",
		page: "identity",
	},
	{
		detail: "A TanStack Start app on a shadcn/ui design system, with forms rendered from one Zod schema.",
		key: "web",
		page: "forms",
	},
	{
		detail:
			"Flutter apps themed from the same design tokens as the web app. The app product has one; the web product leaves it out, and a generator adds one.",
		key: "mobile",
		page: "adding-a-mobile-app",
	},
	{
		detail: "OpenTelemetry from the browser to Mongo, through a Collector into local Grafana.",
		key: "observability",
		page: "observability",
	},
	{
		detail: "Nx generators for models, contracts, domains, services and apps, so new code is generated, not copied.",
		key: "generators",
		page: "generators",
	},
	{
		detail:
			"An AGENTS.md rulebook, repo skills and generators, so an assistant reads a few small files and writes code the way the repo already does.",
		key: "ai-native",
		page: "principles",
	},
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
	["products", "web (beta) and app", "A web app, or a Flutter app with a marketing website."],
	["package", "shared code on npm", "Your project installs the @gentlemans-stack packages and owns everything else."],
	["missing", "not included", "Billing, notifications and file upload. The app product has no admin screens."],
	["cloud", "none required", "Google Cloud Run is optional. Its deploy was checked by dry run only, never on a real project."],
] as const;

const AI_COMMANDS = [
	{ text: "pnpm nx g @gentlemans-stack/nx-plugin:<generator> --dry-run" },
	{ text: "pnpm verify" },
	{ text: "node scripts/checks/docs-lint.mjs" },
] as const;

/** The files an assistant reads, as they sit in the repo. The notes repeat the copy beside them. */
const AI_FILES = [
	{ depth: 0, folder: false, name: "AGENTS.md", note: "rules and recipes" },
	{ depth: 0, folder: false, name: "CLAUDE.md", note: "imports AGENTS.md" },
	{ depth: 0, folder: true, name: ".claude/skills/", note: "recurring jobs" },
	{ depth: 1, folder: true, name: "api-endpoints/", note: "an endpoint" },
	{ depth: 1, folder: true, name: "form-builder/", note: "a form" },
	{ depth: 1, folder: true, name: "domain-repository-tests/", note: "repository tests" },
	{ depth: 1, folder: true, name: "add-flutter-page/", note: "a Flutter page" },
	{ depth: 0, folder: false, name: "docs/README.md", note: "the docs map" },
] as const;

const HEADLINE = "Good manners for AI-native code.".split(" ");

const H2 = "text-balance font-bold text-3xl tracking-tight md:text-4xl";
const SECTION = "mx-auto w-full max-w-6xl px-6 py-24";
const TEXT_LINK = `font-medium underline decoration-border underline-offset-4 transition-colors hover:decoration-primary ${FOCUS}`;

const HomePage = () => {
	const root = useRef<HTMLDivElement>(null);
	useLandingMotion(root);

	return (
		<div className="bg-background text-foreground" ref={root}>
			<header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-5">
				<span className="flex items-center gap-2 font-semibold tracking-tight">
					<LogoMark className="size-7" />
					Gentleman's Stack
				</span>
				<nav aria-label="Primary" className="flex flex-wrap items-center gap-4 text-sm sm:gap-6">
					<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: "overview" }} to="/docs/$">
						Docs
					</Link>
					<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: "backlog" }} to="/docs/$">
						Roadmap
					</Link>
					<a className={`rounded-sm hover:underline ${FOCUS}`} href={STORYBOOK_URL}>
						Storybook
					</a>
					<a className={`rounded-sm hover:underline ${FOCUS}`} href={GITHUB_URL}>
						GitHub
					</a>
					<ThemeSwitch mode="light-dark-system" />
				</nav>
			</header>

			{/* z-10 lifts main's layer, and the hat inside it, above the footer, so the hat lands in front of the wordmark. */}
			<main className="relative isolate z-10">
				<section className="relative" data-hero>
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-x-0 top-0 -bottom-72 -z-10 overflow-hidden"
						data-hero-backdrop
					>
						<div className="absolute inset-0" data-hero-grid />
						<div className="absolute top-0 left-0 size-[34rem] -translate-1/2 rounded-full" data-hero-glow />
					</div>
					<div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 pt-10 pb-20 md:pt-14 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
						<div>
							<p className="text-primary mb-5 font-mono text-sm tracking-[0.2em] uppercase" data-reveal>
								Vibing with values
							</p>
							<h1 className="max-w-3xl text-5xl leading-[1.04] font-bold tracking-tight text-balance md:text-6xl 2xl:text-7xl">
								{/* Each word is its key: keep the headline free of repeated words. */}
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
							<p className="text-muted-foreground mt-6 max-w-xl text-lg text-pretty md:text-xl" data-reveal>
								A production-grade SaaS foundation: sign-in, an admin portal and workspaces, as a web app or a mobile app with its
								APIs, in one Nx monorepo. Written rules, repo skills and build checks keep each change in the right place, whether a
								person or an assistant made it. Name your project and one command makes it yours.
							</p>
						</div>
						<div className="relative">
							<JourneyHat className="-top-20 right-0 lg:-top-22 lg:right-auto lg:-left-16" size={128} />
							<HeroStart />
						</div>
					</div>
				</section>

				<section aria-labelledby="areas-heading" className="mx-auto w-full max-w-6xl px-6 pt-20 pb-24">
					<div className="relative">
						<h2 className={H2} id="areas-heading">
							What you get
						</h2>
					</div>
					<AreaList areas={AREAS} />
				</section>

				<LayerWalk />
				<RebrandDemo />

				<section aria-labelledby="principles-heading" className={`${SECTION} grid gap-10 md:grid-cols-[0.8fr_1.2fr] md:gap-14`}>
					<div className="md:sticky md:top-10 md:self-start">
						<h2 className={H2} id="principles-heading">
							Opinions, written down
						</h2>
						<p className="text-muted-foreground mt-4 text-lg text-pretty">
							One answer per choice, with the reason next to it. If you disagree, the reason tells you what to change.
						</p>
						<div className="mt-6 flex flex-col items-start gap-3">
							<Link className={TEXT_LINK} params={{ _splat: "principles" }} to="/docs/$">
								Read the principles
							</Link>
							<Link className={TEXT_LINK} params={{ _splat: "stack" }} to="/docs/$">
								See why each library was chosen
							</Link>
						</div>
					</div>
					<Panel
						title={
							<>
								<FileGlyph />
								principles
							</>
						}
					>
						<dl className="divide-border divide-y">
							{PRINCIPLES.map(([slug, detail]) => (
								<div className="grid gap-1.5 px-5 py-5" data-reveal key={slug}>
									<dt className="flex items-center gap-2.5 font-mono text-sm font-medium">
										<span aria-hidden="true" className="bg-primary size-1.5 rounded-full" />
										{slug}
									</dt>
									<dd className="text-muted-foreground pl-4 text-pretty">{detail}</dd>
								</div>
							))}
						</dl>
					</Panel>
				</section>

				<section aria-labelledby="ai-heading" className="border-border bg-muted/40 border-y">
					<div className={`${SECTION} grid gap-10 md:grid-cols-2 md:items-center md:gap-14`}>
						<div>
							<h2 className={H2} id="ai-heading">
								The docs are the assistant's rulebook
							</h2>
							<p className="text-muted-foreground mt-4 text-lg text-pretty">
								An assistant writes code fast, and without rules that code runs but drifts from production grade: untested, loosely
								typed, hard to change. Here the rules are written down. <code className="font-mono text-base">AGENTS.md</code> is
								the file every AI coding tool reads, and these pages are the same Markdown files. Repo skills cover the recurring
								jobs (an endpoint, a form, repository tests, a Flutter page), and{" "}
								<code className="font-mono text-base">pnpm verify</code> fails when a change crosses a boundary.
							</p>
						</div>
						<div className="flex min-w-0 flex-col gap-4">
							<div className="relative">
								<Panel title="what an assistant reads">
									<div className="relative p-1.5" data-read>
										<div
											aria-hidden="true"
											className="bg-muted pointer-events-none invisible absolute inset-x-1.5 top-0 rounded-md opacity-0"
											data-read-highlight
										/>
										<ul className="font-mono text-sm">
											{AI_FILES.map((file) => (
												<li
													className={`relative flex items-center justify-between gap-3 rounded-md py-1.5 pr-3 ${file.depth ? "pl-9" : "pl-3"}`}
													key={file.name}
												>
													<span className="flex min-w-0 items-center gap-2">
														{file.folder ? (
															<FolderGlyph className="text-muted-foreground" />
														) : (
															<FileGlyph className="text-muted-foreground" />
														)}
														<span className="truncate">{file.name}</span>
													</span>
													<span className="text-muted-foreground hidden shrink-0 text-xs lg:inline">{file.note}</span>
												</li>
											))}
										</ul>
									</div>
								</Panel>
							</div>
							<Terminal lines={AI_COMMANDS} title="the checks an assistant runs" />
						</div>
					</div>
				</section>

				<section aria-labelledby="status-heading" className={SECTION}>
					<h2 className={H2} id="status-heading">
						What it is not
					</h2>
					<Panel className="mt-8" title="status">
						<dl className="divide-border divide-y">
							{STATUS.map(([key, value, note]) => (
								<div
									className="grid gap-1 px-5 py-4 md:grid-cols-[9rem_14rem_1fr] md:items-baseline md:gap-6"
									data-reveal
									key={key}
								>
									<dt className="font-mono text-sm font-medium">{key}</dt>
									<dd className="text-primary flex items-center gap-2 font-mono text-sm">
										<span aria-hidden="true" className="border-primary size-1.5 rounded-full border" />
										{value}
									</dd>
									<dd className="text-muted-foreground text-pretty">{note}</dd>
								</div>
							))}
						</dl>
					</Panel>
					<div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
						<Link className={TEXT_LINK} params={{ _splat: "choosing-a-product" }} to="/docs/$">
							Choose a product
						</Link>
						<Link className={TEXT_LINK} params={{ _splat: "backlog" }} to="/docs/$">
							Read the roadmap
						</Link>
					</div>
				</section>

				<section aria-labelledby="start-heading" className="border-border bg-muted/40 border-t" id="start">
					<div className={SECTION}>
						<h2 className={`max-w-3xl ${H2}`} id="start-heading">
							Name it, download it, then build on it.
						</h2>
						<p className="text-muted-foreground mt-4 max-w-2xl text-lg text-pretty">
							Type your project name and every command below follows it. The first one downloads the stack and renames it, so
							nothing asks you a question afterwards.
						</p>
						<QuickStart />
						<div className="mt-8 flex flex-wrap gap-3">
							<Link
								className={`${BUTTON} bg-primary text-primary-foreground hover:bg-primary/90`}
								params={{ _splat: "overview" }}
								to="/docs/$"
							>
								Read the docs
							</Link>
							<a className={`${BUTTON} border-border bg-card hover:bg-muted border`} href={GITHUB_URL}>
								View on GitHub
							</a>
						</div>
					</div>
				</section>
			</main>

			<footer className="border-border border-t">
				<div className="mx-auto w-full max-w-6xl overflow-x-clip px-6 pt-24 pb-4">
					<p className="relative inline-block font-sans text-[min(9.5vw,7.5rem)] leading-none font-bold tracking-tight">
						<HatStop className="top-[-0.8em] left-[-0.5em] size-[1.4em]" />
						Gentleman's <span className="text-primary">Stack</span>
					</p>
				</div>
				<div className="text-muted-foreground mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm">
					<span>
						Gentleman's Stack, made by{" "}
						<a className={`text-foreground rounded-sm font-medium hover:underline ${FOCUS}`} href={AUTHOR.url}>
							Sanyam Arya
						</a>{" "}
						and designed by{" "}
						<a className={`text-foreground rounded-sm font-medium hover:underline ${FOCUS}`} href={DESIGNER.url}>
							{DESIGNER.name}
						</a>
						.{" "}
						<a
							className={`text-foreground rounded-sm font-medium hover:underline ${FOCUS}`}
							href={`${GITHUB_URL}/blob/main/LICENSE`}
						>
							MIT License
						</a>
						.
					</span>
					<nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
						<Link className={`rounded-sm hover:underline ${FOCUS}`} params={{ _splat: "overview" }} to="/docs/$">
							Docs
						</Link>
						<a className={`rounded-sm hover:underline ${FOCUS}`} href={STORYBOOK_URL}>
							Storybook
						</a>
						<a className={`rounded-sm hover:underline ${FOCUS}`} href={GITHUB_URL}>
							Source on GitHub
						</a>
						<Link className={`rounded-sm hover:underline ${FOCUS}`} to="/privacy">
							Privacy
						</Link>
						<CookieSettingsButton className={`cursor-pointer rounded-sm hover:underline ${FOCUS}`} />
					</nav>
				</div>
			</footer>
		</div>
	);
};

const HOME_TITLE = `${SITE_NAME}: good manners for AI-native code`;

/** Structured data for search engines: the site, and the repository it documents, both credited to the author. */
const JSON_LD = {
	"@context": "https://schema.org",
	"@graph": [
		{ "@type": "WebSite", author: { "@type": "Person", ...AUTHOR }, description: SITE_DESCRIPTION, name: SITE_NAME, url: SITE_URL },
		{
			"@type": "SoftwareSourceCode",
			author: { "@type": "Person", ...AUTHOR },
			codeRepository: GITHUB_URL,
			description: SITE_DESCRIPTION,
			name: SITE_NAME,
			programmingLanguage: ["TypeScript", "Dart"],
			url: SITE_URL,
		},
	],
};

export const Route = createFileRoute("/")({
	component: HomePage,
	head: () => ({
		...pageHead({ description: SITE_DESCRIPTION, path: "/", title: HOME_TITLE }),
		scripts: [{ children: JSON.stringify(JSON_LD), type: "application/ld+json" }],
	}),
});
