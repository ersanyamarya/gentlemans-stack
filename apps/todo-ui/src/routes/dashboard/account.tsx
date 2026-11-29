import { createFileRoute, redirect } from "@tanstack/react-router";

// Moved into Settings; this keeps old links and bookmarks working.
export const Route = createFileRoute("/dashboard/account")({
	beforeLoad: ({ search }) => {
		throw redirect({ replace: true, search: { section: search.section }, to: "/dashboard/settings/account" });
	},
	validateSearch: (search: Record<string, unknown>): { section?: "accounts" | "delete" | "security" | "sessions" } => ({
		section:
			search.section === "accounts" || search.section === "delete" || search.section === "security" || search.section === "sessions"
				? search.section
				: undefined,
	}),
});
