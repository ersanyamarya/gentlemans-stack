import { SectionNav } from "@gentlemans-stack/design-system";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useCallback } from "react";
import { AccountsPanel } from "../../features/account/accounts-panel";
import { DeletePanel } from "../../features/account/delete-panel";
import { ProfileForm } from "../../features/account/profile-form";
import { SecurityPanel } from "../../features/account/security-panel";
import { SessionList } from "../../features/account/session-list";
import { m } from "../../paraglide/messages.js";

const SECTIONS = ["profile", "security", "sessions", "accounts", "delete"] as const;
type Section = (typeof SECTIONS)[number];

const isSection = (value: unknown): value is Section => SECTIONS.some((section) => section === value);

const sectionItems = (): { id: Section; label: string }[] => [
	{ id: "profile", label: m.account_tab_profile() },
	{ id: "security", label: m.account_tab_security() },
	{ id: "sessions", label: m.account_tab_sessions() },
	{ id: "accounts", label: m.account_tab_accounts() },
	{ id: "delete", label: m.account_tab_delete() },
];

const SessionsPanel = () => {
	const navigate = useNavigate();
	const handleReauth = useCallback(
		() => navigate({ search: { redirect: "/dashboard/settings/account?section=sessions" }, to: "/login" }),
		[navigate]
	);

	return <SessionList onReauth={handleReauth} />;
};

const PANELS: Record<Section, () => ReactNode> = {
	accounts: AccountsPanel,
	delete: DeletePanel,
	profile: ProfileForm,
	security: SecurityPanel,
	sessions: SessionsPanel,
};

const AccountPart = () => {
	const { section }: { section?: Section } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const handleSection = useCallback(
		(next: Section) => navigate({ replace: true, search: { section: next === "profile" ? undefined : next } }),
		[navigate]
	);
	const Panel = PANELS[section ?? "profile"];

	return (
		<div className="grid gap-6 lg:grid-cols-[12rem_1fr] lg:gap-12">
			<SectionNav
				ariaLabel={m.settings_sections()}
				items={sectionItems()}
				onValueChange={handleSection}
				value={section ?? "profile"}
			/>
			<div className="max-w-xl">
				<Panel />
			</div>
		</div>
	);
};

export const Route = createFileRoute("/dashboard/settings/account")({
	component: AccountPart,
	staticData: { title: () => m.settings_part_account() },
	validateSearch: (search: Record<string, unknown>): { section?: Section } => ({
		section: isSection(search.section) && search.section !== "profile" ? search.section : undefined,
	}),
});
