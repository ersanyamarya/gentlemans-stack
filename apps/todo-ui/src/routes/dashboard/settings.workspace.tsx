import { Button, SectionNav } from "@gentlemans-stack/design-system";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { useWorkspaceAccess } from "../../features/workspace-settings/use-workspace-access";
import type { WorkspaceSection } from "../../features/workspace-settings/workspace-settings";
import { WORKSPACE_SECTIONS, WorkspaceSettings } from "../../features/workspace-settings/workspace-settings";
import { CreateWorkspaceDialog } from "../../features/workspaces/create-workspace-dialog";
import { m } from "../../paraglide/messages.js";

const isSection = (value: unknown): value is WorkspaceSection => WORKSPACE_SECTIONS.some((section) => section === value);

const WorkspacePart = () => {
	const { section }: { section?: WorkspaceSection } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const { can } = useWorkspaceAccess();
	const [createOpen, setCreateOpen] = useState(false);
	const openCreate = useCallback(() => setCreateOpen(true), []);
	const handleSection = useCallback(
		(next: WorkspaceSection) => navigate({ replace: true, search: { section: next === "members" ? undefined : next } }),
		[navigate]
	);
	const items: { id: WorkspaceSection; label: string }[] = [
		{ id: "members", label: m.ws_tab_members() },
		...(can("member:invite") ? [{ id: "invites" as const, label: m.ws_tab_invites() }] : []),
		...(can("audit:read") ? [{ id: "activity" as const, label: m.ws_tab_activity() }] : []),
		{ id: "general", label: m.ws_tab_general() },
	];
	const current = section ?? "members";

	return (
		<div className="grid gap-6 lg:grid-cols-[14rem_1fr] lg:gap-12">
			<div className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
				<Button className="justify-start" onClick={openCreate} variant="outline">
					<Plus />
					{m.workspace_create_title()}
				</Button>
				<SectionNav ariaLabel={m.ws_sections()} items={items} onValueChange={handleSection} value={current} />
			</div>
			<div className="max-w-3xl">
				<WorkspaceSettings onCreate={openCreate} section={current} />
			</div>
			<CreateWorkspaceDialog onOpenChange={setCreateOpen} open={createOpen} />
		</div>
	);
};

export const Route = createFileRoute("/dashboard/settings/workspace")({
	component: WorkspacePart,
	staticData: { title: () => m.settings_part_workspace() },
	validateSearch: (search: Record<string, unknown>): { section?: WorkspaceSection } => ({
		section: isSection(search.section) && search.section !== "members" ? search.section : undefined,
	}),
});
