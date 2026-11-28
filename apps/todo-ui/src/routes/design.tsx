import { ThemeToggle, TokenShowcase } from "@gentlemans-stack/design-system";
import { createFileRoute } from "@tanstack/react-router";
import { SidebarSample } from "../features/design/sidebar-sample";

const DesignPage = () => (
	<main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 px-6 py-16">
		<div className="flex items-center justify-between">
			<div className="flex flex-col gap-1">
				<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">Design system</p>
				<h1 className="text-balance font-bold text-4xl tracking-tight">Tokens</h1>
				<p className="max-w-xl text-pretty text-muted-foreground">
					Rendered from <code>ui-libs/design-tokens/src/tokens.json</code>, the same source the mobile app is generated from.
				</p>
			</div>
			<ThemeToggle />
		</div>
		<TokenShowcase />
		<section className="flex flex-col gap-3">
			<h2 className="font-semibold text-2xl tracking-tight">Sidebar</h2>
			{/* The transform makes the sidebar's fixed positioning relative to this box, so the sample stays inside it. */}
			<div className="overflow-hidden rounded-lg border" style={{ transform: "translateZ(0)" }}>
				<SidebarSample />
			</div>
		</section>
	</main>
);

export const Route = createFileRoute("/design")({ component: DesignPage });
