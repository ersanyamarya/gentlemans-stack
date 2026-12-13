import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActiveWorkspaceProvider } from "../workspaces/active-workspace";
import type { WorkspaceSection } from "./workspace-settings";
import { WorkspaceSettings } from "./workspace-settings";

const { WORKSPACE_ID, mutation, profiles, query, state } = vi.hoisted(() => ({
	mutation: () => ({ mutationOptions: () => ({ mutationFn: async () => ({}) }) }),
	profiles: [
		{ email: "owner@example.com", name: "Olga Owner", role: "owner", userId: "u-owner" },
		{ email: "admin@example.com", name: "Adam Admin", role: "admin", userId: "u-admin" },
		{ email: "member@example.com", name: "Mia Member", role: "member", userId: "u-member" },
	],
	query: (name: string, data: () => unknown) => ({
		key: () => [name],
		queryOptions: () => ({ queryFn: async () => data(), queryKey: [name] }),
	}),
	state: { callerId: "u-owner", members: [] as { role: string; userId: string }[] },
	WORKSPACE_ID: "a".repeat(24),
}));

vi.mock("../../lib/auth-client", () => ({
	authClient: { useSession: () => ({ data: { user: { id: state.callerId } } }) },
}));

vi.mock("../../lib/iam-orpc", async () => {
	const { skipToken } = await import("@tanstack/react-query");
	return {
		iamOrpc: {
			audit: {
				list: {
					infiniteOptions: (options: object) => ({
						...options,
						queryFn: async () => ({
							items: [
								{
									action: "workspace.renamed",
									actor: { id: "u-owner", name: "Olga Owner", type: "user" },
									at: new Date(Date.now() - 5 * 60_000).toISOString(),
									context: { requestId: "r1", service: "iam-service" },
									id: "e".repeat(24),
									outcome: "success",
									target: { id: WORKSPACE_ID, label: "Home", type: "workspace" },
									workspaceId: WORKSPACE_ID,
								},
							],
						}),
						queryKey: ["audit"],
					}),
				},
			},
			invitations: {
				create: mutation(),
				key: () => ["invitations"],
				list: {
					key: () => ["invitations"],
					queryOptions: ({ input }: { input: unknown }) => ({
						queryFn:
							input === skipToken
								? skipToken
								: async () => [{ email: "new@example.com", expiresAt: "2099-01-01T00:00:00.000Z", id: "i1", role: "member" }],
						queryKey: ["invitations", input === skipToken ? "skipped" : input],
					}),
				},
				revoke: mutation(),
			},
			key: () => [],
			members: { list: query("members", () => profiles), remove: mutation(), setRole: mutation() },
			workspaces: {
				create: mutation(),
				delete: mutation(),
				listMine: query("mine", () => [
					{ createdAt: "2026-01-01T00:00:00.000Z", id: WORKSPACE_ID, members: state.members, name: "Home" },
				]),
				transferOwner: mutation(),
				update: mutation(),
			},
		},
	};
});

const renderPage = (callerId: string, section: WorkspaceSection) => {
	state.callerId = callerId;
	state.members = profiles.map(({ role, userId }) => ({ role, userId }));
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<ActiveWorkspaceProvider>
				<WorkspaceSettings onCreate={vi.fn()} section={section} />
			</ActiveWorkspaceProvider>
		</QueryClientProvider>
	);
};

afterEach(() => {
	cleanup();
	window.localStorage.clear();
});

describe("WorkspaceSettings", () => {
	it("gives an owner role controls for the other members", async () => {
		renderPage("u-owner", "members");

		expect(await screen.findByText("Mia Member")).toBeTruthy();
		expect(screen.getByLabelText("Role of Mia Member")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Remove Mia Member" })).toBeTruthy();
	});

	it("shows an admin the invites section but no controls on an owner", async () => {
		renderPage("u-admin", "invites");

		await waitFor(() => expect(screen.getByRole("button", { name: "Invite member" })).toBeTruthy());
		cleanup();
		renderPage("u-admin", "members");
		expect(await screen.findByText("Olga Owner")).toBeTruthy();
		expect(screen.queryByLabelText("Role of Olga Owner")).toBeNull();
		expect(screen.queryByRole("button", { name: "Remove Olga Owner" })).toBeNull();
		expect(screen.getByLabelText("Role of Mia Member")).toBeTruthy();
	});

	it("shows a member the read-only list even when asked for invites", async () => {
		renderPage("u-member", "invites");

		expect(await screen.findByText("Adam Admin")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
		expect(screen.queryByLabelText("Role of Adam Admin")).toBeNull();
		expect(screen.queryByRole("button", { name: "Remove Adam Admin" })).toBeNull();
	});

	it("shows an owner and an admin the trail with a readable action and a relative time", async () => {
		renderPage("u-admin", "activity");

		expect(await screen.findByText("Renamed the workspace")).toBeTruthy();
		expect(within(screen.getByRole("table")).getByText("Olga Owner")).toBeTruthy();
		expect(screen.getByText("5 minutes ago")).toBeTruthy();
		expect(screen.getByText("Done")).toBeTruthy();
	});

	it("shows a member the members list, not the trail, even when asked for it", async () => {
		renderPage("u-member", "activity");

		expect(await screen.findByText("Adam Admin")).toBeTruthy();
		expect(screen.queryByText("Renamed the workspace")).toBeNull();
	});

	it("lists an invited email in the members as Pending for people who can invite, and hides it from a member", async () => {
		renderPage("u-admin", "members");
		expect(await screen.findByText("new@example.com")).toBeTruthy();
		expect(screen.getByText("Pending")).toBeTruthy();
		cleanup();

		renderPage("u-member", "members");
		expect(await screen.findByText("Adam Admin")).toBeTruthy();
		expect(screen.queryByText("new@example.com")).toBeNull();
	});
});
