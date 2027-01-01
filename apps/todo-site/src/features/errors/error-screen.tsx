import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { m } from "../../paraglide/messages.js";

export const ErrorScreen = ({ reset }: ErrorComponentProps) => {
	const router = useRouter();
	const retry = () => {
		reset();
		router.invalidate();
	};

	return (
		<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
			<h1 className="text-3xl font-bold tracking-tight">{m.error_screen_title()}</h1>
			<p>{m.error_screen_description()}</p>
			<div className="flex gap-4">
				<button className="rounded-md border px-4 py-2" onClick={retry} type="button">
					{m.error_screen_retry()}
				</button>
				<Link className="px-4 py-2 underline" to="/">
					{m.error_screen_home()}
				</Link>
			</div>
		</main>
	);
};
