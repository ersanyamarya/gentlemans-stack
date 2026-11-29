import { Tabs, TabsList, TabsTrigger } from "@gentlemans-stack/design-system";
import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";
import { PageHeader } from "../../features/dashboard/page-header";
import { useWorkspaceAccess } from "../../features/workspace-settings/use-workspace-access";
import { useActiveWorkspace } from "../../features/workspaces/active-workspace";
import { m } from "../../paraglide/messages.js";

type Part = "account" | "workspace";

/** The parts of Settings: Account for everyone, Workspace only for people who run one (or have none to start). */
const SettingsLayout = () => {
	const navigate = useNavigate();
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const { isLoading, workspaces } = useActiveWorkspace();
	const { canManage } = useWorkspaceAccess();
	const part: Part = pathname.endsWith("/workspace") ? "workspace" : "account";
	const showWorkspace = !isLoading && (workspaces.length === 0 || canManage);
	const handlePart = useCallback(
		(next: string) => navigate({ to: next === "workspace" ? "/dashboard/settings/workspace" : "/dashboard/settings/account" }),
		[navigate]
	);

	return (
		<>
			<PageHeader description={m.settings_intro()} title={m.settings_title()} />
			<div className="flex flex-col gap-8">
				{showWorkspace ? (
					<Tabs onValueChange={handlePart} value={part}>
						<TabsList aria-label={m.settings_parts()}>
							<TabsTrigger value="account">{m.settings_part_account()}</TabsTrigger>
							<TabsTrigger value="workspace">{m.settings_part_workspace()}</TabsTrigger>
						</TabsList>
					</Tabs>
				) : null}
				<Outlet />
			</div>
		</>
	);
};

export const Route = createFileRoute("/dashboard/settings")({
	component: SettingsLayout,
	staticData: { title: () => m.settings_title() },
});
