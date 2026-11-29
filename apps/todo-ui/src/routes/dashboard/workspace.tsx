import { createFileRoute, redirect } from "@tanstack/react-router";

// Moved into Settings > Workspace; this keeps old links and bookmarks working.
export const Route = createFileRoute("/dashboard/workspace")({
	beforeLoad: () => {
		throw redirect({ replace: true, to: "/dashboard/settings/workspace" });
	},
});
