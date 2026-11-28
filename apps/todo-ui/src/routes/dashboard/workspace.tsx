import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceSettings } from "../../features/workspace-settings/workspace-settings";
import { m } from "../../paraglide/messages.js";

// Reached from the profile menu, so it has a breadcrumb title but no sidebar entry.
export const Route = createFileRoute("/dashboard/workspace")({
	component: WorkspaceSettings,
	staticData: { title: () => m.ws_title() },
});
