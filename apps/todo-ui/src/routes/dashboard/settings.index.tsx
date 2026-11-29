import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/settings/")({
	beforeLoad: () => {
		throw redirect({ replace: true, to: "/dashboard/settings/account" });
	},
});
