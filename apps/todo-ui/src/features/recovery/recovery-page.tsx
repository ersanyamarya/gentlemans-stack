import { Card, LogoMark } from "@gentlemans-stack/design-system";
import type { ReactNode } from "react";

/** The layout of the sign-in page, for the pages a mailed link or "Forgot password?" opens. */
export const RecoveryPage = ({ children, title }: { children: ReactNode; title: string }) => (
	<main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-16">
		<LogoMark className="size-10" />
		<h1 className="text-3xl font-bold tracking-tight">{title}</h1>
		<Card className="flex flex-col gap-4 p-6">{children}</Card>
	</main>
);
