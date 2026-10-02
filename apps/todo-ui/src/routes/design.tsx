import { ThemeToggle, TokenShowcase } from "@gentlemans-stack/design-system";
import { createFileRoute } from "@tanstack/react-router";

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
	</main>
);

export const Route = createFileRoute("/design")({ component: DesignPage });
