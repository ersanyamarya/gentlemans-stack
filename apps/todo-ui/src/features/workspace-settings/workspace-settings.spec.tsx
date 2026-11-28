import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActiveWorkspaceProvider } from "../workspaces/active-workspace";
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

vi.mock("../../lib/iam-orpc", () => ({
	iamOrpc: {
		invitations: { create: mutation(), key: () => ["invitations"], list: query("invitations", () => []), revoke: mutation() },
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
}));

const renderPage = (callerId: string) => {
	state.callerId = callerId;
	state.members = profiles.map(({ role, userId }) => ({ role, userId }));
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<ActiveWorkspaceProvider>
				<WorkspaceSettings />
			</ActiveWorkspaceProvider>
		</QueryClientProvider>
	);
};

afterEach(() => {
	cleanup();
	window.localStorage.clear();
});

describe("WorkspaceSettings", () => {
	it("gives an owner every tab and role controls for the others", async () => {
		renderPage("u-owner");

		await waitFor(() => expect(screen.getByRole("tab", { name: "Invites" })).toBeTruthy());
		expect(screen.getByRole("tab", { name: "General" })).toBeTruthy();
		expect(await screen.findByText("Mia Member")).toBeTruthy();
		expect(screen.getByLabelText("Role of Mia Member")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Remove Mia Member" })).toBeTruthy();
	});

	it("shows an admin the invites tab but no controls on an owner", async () => {
		renderPage("u-admin");

		await waitFor(() => expect(screen.getByRole("tab", { name: "Invites" })).toBeTruthy());
		expect(await screen.findByText("Olga Owner")).toBeTruthy();
		expect(screen.queryByLabelText("Role of Olga Owner")).toBeNull();
		expect(screen.queryByRole("button", { name: "Remove Olga Owner" })).toBeNull();
		expect(screen.getByLabelText("Role of Mia Member")).toBeTruthy();
	});

	it("shows a member the list read-only and no invites tab", async () => {
		renderPage("u-member");

		expect(await screen.findByText("Adam Admin")).toBeTruthy();
		expect(screen.queryByRole("tab", { name: "Invites" })).toBeNull();
		expect(screen.queryByLabelText("Role of Adam Admin")).toBeNull();
		expect(screen.queryByRole("button", { name: "Remove Adam Admin" })).toBeNull();
	});
});
