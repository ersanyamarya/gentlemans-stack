import { Button, LogoMark } from "@gentlemans-stack/design-system";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { m } from "../../paraglide/messages.js";

/** What a crashed route shows. The error itself is reported, never shown: its message can hold internal detail. */
export const ErrorScreen = ({ reset }: ErrorComponentProps) => {
	const router = useRouter();
	const retry = () => {
		reset();
		router.invalidate();
	};

	return (
		<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
			<LogoMark className="size-10" />
			<h1 className="text-3xl font-bold tracking-tight">{m.error_screen_title()}</h1>
			<p className="text-muted-foreground">{m.error_screen_description()}</p>
			<div className="flex gap-3">
				<Button onClick={retry}>{m.error_screen_retry()}</Button>
				<Button asChild variant="outline">
					<Link to="/">{m.error_screen_home()}</Link>
				</Button>
			</div>
		</main>
	);
};
