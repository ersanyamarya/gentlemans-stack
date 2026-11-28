import { createFileRoute, redirect } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { UsersTable } from "../../features/admin/users-table";
import { PageHeader } from "../../features/dashboard/page-header";
import { m } from "../../paraglide/messages.js";

export const AdminPage = () => (
	<>
		<PageHeader description={m.admin_intro()} title={m.admin_title()} />
		<UsersTable />
	</>
);

// UX only: IAM's admin endpoints refuse a non-admin whatever this redirect does.
export const Route = createFileRoute("/dashboard/admin")({
	beforeLoad: ({ context }) => {
		if (context.user.role !== "admin") {
			throw redirect({ to: "/dashboard" });
		}
	},
	component: AdminPage,
	staticData: { title: () => m.nav_admin(), nav: { icon: Shield, label: () => m.nav_admin(), order: 90, roles: ["admin"] } },
});
