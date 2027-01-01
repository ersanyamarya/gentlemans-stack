import { Link } from "@tanstack/react-router";
import { m } from "../../paraglide/messages.js";

/** The static host serves the prerendered `/404` for every unknown address, so this must not depend on the address. */
export const NotFoundScreen = () => (
	<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
		<h1 className="text-3xl font-bold tracking-tight">{m.not_found_title()}</h1>
		<p>{m.not_found_description()}</p>
		<Link className="underline" to="/">
			{m.error_screen_home()}
		</Link>
	</main>
);
