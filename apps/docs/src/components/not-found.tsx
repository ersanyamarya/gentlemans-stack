import { Link } from "@tanstack/react-router";

export const NotFound = () => (
	<main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
		<h1 className="text-4xl font-bold tracking-tight text-balance">Page not found</h1>
		<Link className="font-medium underline" to="/">
			Go to the start page
		</Link>
	</main>
);
