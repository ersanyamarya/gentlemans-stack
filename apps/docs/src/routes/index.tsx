import { createFileRoute, Link } from "@tanstack/react-router";

const HomePage = () => (
	<main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
		<h1 className="text-balance font-bold text-4xl tracking-tight">gentlemans-stack</h1>
		<Link className="font-medium underline" params={{ _splat: "backlog" }} to="/docs/$">
			Read the backlog
		</Link>
	</main>
);

export const Route = createFileRoute("/")({ component: HomePage });
