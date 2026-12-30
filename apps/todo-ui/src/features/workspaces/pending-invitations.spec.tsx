import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PendingInvitations } from "./pending-invitations";

const mocks = vi.hoisted(() => ({
	accept: vi.fn(async (input: { invitationId: string }) => ({ id: "w1", name: `Joined ${input.invitationId}` })),
	invitations: { current: [] as unknown[] },
	navigate: vi.fn(),
	pathname: { current: "/dashboard/todos" },
	setActiveId: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
	useLocation: ({ select }: { select: (location: { pathname: string }) => unknown }) =>
		select({ pathname: mocks.pathname.current }),
	useNavigate: () => mocks.navigate,
}));

vi.mock("./active-workspace", () => ({
	useActiveWorkspace: () => ({ active: null, isLoading: false, setActiveId: mocks.setActiveId, workspaces: [] }),
}));

vi.mock("../../lib/iam-orpc", () => ({
	iamOrpc: {
		invitations: {
			acceptMine: { mutationOptions: (options: object) => ({ ...options, mutationFn: mocks.accept }) },
			listMine: {
				queryOptions: () => ({
					queryFn: async () => mocks.invitations.current,
					queryKey: ["mine", mocks.invitations.current.length],
				}),
			},
		},
		key: () => ["iam"],
	},
}));

const renderBanner = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<PendingInvitations />
		</QueryClientProvider>
	);

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

describe("PendingInvitations", () => {
	it("renders nothing without invitations", async () => {
		mocks.invitations.current = [];
		const { container } = renderBanner();

		await waitFor(() => expect(container.querySelector("section")).toBeNull());
	});

	it("lists each invitation with its workspace and role, and joins on click", async () => {
		mocks.invitations.current = [{ id: "i1", role: "admin", workspaceName: "Acme" }];
		renderBanner();

		expect(await screen.findByText("You are invited to Acme as Admin.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Join workspace" }));

		await waitFor(() => expect(mocks.accept).toHaveBeenCalled());
		expect(mocks.accept.mock.calls[0]?.[0]).toEqual({ invitationId: "i1" });
		await waitFor(() => expect(mocks.setActiveId).toHaveBeenCalledWith("w1"));
	});

	it.each([
		["/dashboard/invite", [[{ to: "/dashboard" }]]],
		["/dashboard/todos", []],
	])("leaves %s only when it is the invitation page", async (pathname, calls) => {
		mocks.pathname.current = pathname;
		mocks.invitations.current = [{ id: "i1", role: "admin", workspaceName: "Acme" }];
		renderBanner();

		fireEvent.click(await screen.findByRole("button", { name: "Join workspace" }));

		await waitFor(() => expect(mocks.setActiveId).toHaveBeenCalledWith("w1"));
		expect(mocks.navigate.mock.calls).toEqual(calls);
	});
});
