import { Button } from "@gentlemans-stack/design-system";
import { createFileRoute, Link } from "@tanstack/react-router";
import { m } from "../paraglide/messages.js";

/*
 * A template, not a privacy policy. Before launch: replace every [gap] in the privacy_* messages of each language, check each
 * statement against what your product really does, have a lawyer read it, and then delete the notice below.
 */
const sections = () => [
	{ body: m.privacy_operator_body(), title: m.privacy_operator_title() },
	{ body: m.privacy_data_body(), title: m.privacy_data_title() },
	{ body: m.privacy_purpose_body(), title: m.privacy_purpose_title() },
	{ body: m.privacy_recipients_body(), title: m.privacy_recipients_title() },
	{ body: m.privacy_retention_body(), title: m.privacy_retention_title() },
	{ body: m.privacy_rights_body(), title: m.privacy_rights_title() },
];

const PrivacyPage = () => (
	<main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start gap-8 px-6 py-16">
		<h1 className="text-3xl font-bold tracking-tight">{m.privacy_title()}</h1>
		<p className="border-destructive w-full rounded-lg border p-4 font-medium" role="note">
			{m.privacy_template_notice()}
		</p>
		{sections().map(({ body, title }) => (
			<section className="flex flex-col gap-2" key={title}>
				<h2 className="text-xl font-semibold tracking-tight">{title}</h2>
				<p className="text-muted-foreground text-pretty wrap-anywhere">{body}</p>
			</section>
		))}
		<Button asChild variant="outline">
			<Link to="/">{m.privacy_back()}</Link>
		</Button>
	</main>
);

export const Route = createFileRoute("/privacy")({ component: PrivacyPage });
