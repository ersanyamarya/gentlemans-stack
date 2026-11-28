import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useCallback } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACTIVE_WORKSPACE_KEY, ActiveWorkspaceProvider, useActiveWorkspace } from "./active-workspace";

const iam = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock("../../lib/iam-orpc", () => ({
	iamOrpc: {
		workspaces: {
			create: { mutationOptions: () => ({}) },
			listMine: {
				key: () => ["workspaces", "mine"],
				queryOptions: () => ({ queryFn: iam.list, queryKey: ["workspaces", "mine"] }),
			},
		},
	},
}));

const first = { createdAt: "2026-01-01T00:00:00.000Z", id: "a".repeat(24), members: [], name: "Personal" };
const second = { ...first, id: "b".repeat(24), name: "Team" };

const Probe = () => {
	const { active, isLoading, setActiveId, workspaces } = useActiveWorkspace();
	const pickTeam = useCallback(() => setActiveId(second.id), [setActiveId]);
	return (
		<div>
			<span data-testid="active">{isLoading ? "loading" : (active?.name ?? "none")}</span>
			<span data-testid="count">{workspaces.length}</span>
			<button onClick={pickTeam} type="button">
				pick team
			</button>
		</div>
	);
};

const renderProbe = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<ActiveWorkspaceProvider>
				<Probe />
			</ActiveWorkspaceProvider>
		</QueryClientProvider>
	);

beforeEach(() => window.localStorage.clear());
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

describe("ActiveWorkspaceProvider", () => {
	it("uses the first workspace when nothing is stored", async () => {
		iam.list.mockResolvedValue([first, second]);
		renderProbe();

		await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("Personal"));
	});

	it("restores the stored workspace", async () => {
		window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, second.id);
		iam.list.mockResolvedValue([first, second]);
		renderProbe();

		await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("Team"));
	});

	it("falls back to the first workspace when the stored one is gone", async () => {
		window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, "c".repeat(24));
		iam.list.mockResolvedValue([first, second]);
		renderProbe();

		await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("Personal"));
	});

	it("switches and remembers the choice", async () => {
		iam.list.mockResolvedValue([first, second]);
		renderProbe();
		await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("Personal"));

		fireEvent.click(screen.getByRole("button", { name: "pick team" }));

		await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("Team"));
		expect(window.localStorage.getItem(ACTIVE_WORKSPACE_KEY)).toBe(second.id);
	});

	it("has no active workspace when the user has none", async () => {
		iam.list.mockResolvedValue([]);
		renderProbe();

		await waitFor(() => expect(screen.getByTestId("active").textContent).toBe("none"));
		expect(screen.getByTestId("count").textContent).toBe("0");
	});
});
