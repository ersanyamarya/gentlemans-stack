import { createFileRoute, redirect } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { UsersTable } from "../../features/admin/users-table";
import { m } from "../../paraglide/messages.js";

export const AdminPage = () => (
	<>
		<div className="flex flex-col gap-1">
			<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">{m.admin_eyebrow()}</p>
			<h1 className="text-balance font-bold text-4xl tracking-tight">{m.admin_title()}</h1>
			<p className="max-w-xl text-pretty text-muted-foreground">{m.admin_intro()}</p>
		</div>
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
	staticData: { nav: { icon: Shield, label: () => m.nav_admin(), order: 90, roles: ["admin"] } },
});
