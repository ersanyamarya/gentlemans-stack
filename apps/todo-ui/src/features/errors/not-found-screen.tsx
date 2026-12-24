import { Button, LogoMark } from "@gentlemans-stack/design-system";
import { Link } from "@tanstack/react-router";
import { m } from "../../paraglide/messages.js";

/** What an address with no page shows. */
export const NotFoundScreen = () => (
	<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
		<LogoMark className="size-10" />
		<h1 className="text-3xl font-bold tracking-tight">{m.not_found_title()}</h1>
		<p className="text-muted-foreground">{m.not_found_description()}</p>
		<div>
			<Button asChild>
				<Link to="/">{m.error_screen_home()}</Link>
			</Button>
		</div>
	</main>
);
