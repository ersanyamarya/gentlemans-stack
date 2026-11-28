import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TodoList } from "./todo-list";

const WORKSPACE_ID = "507f1f77bcf86cd799439022";
const TODO = {
	createdAt: "2026-09-15T10:30:00.000Z",
	done: false,
	id: "507f1f77bcf86cd799439011",
	ownerId: "u1",
	title: "Write plan",
};

const mocks = vi.hoisted(() => ({
	active: { current: null as { id: string; name: string } | null },
	complete: vi.fn(async (input: unknown) => input),
	create: vi.fn(async (input: unknown) => input),
	delete: vi.fn(async (input: unknown) => input),
	listInput: vi.fn(),
	todos: { current: [] as unknown[] },
}));

vi.mock("../workspaces/active-workspace", () => ({
	useActiveWorkspace: () => ({ active: mocks.active.current, isLoading: false, setActiveId: vi.fn(), workspaces: [] }),
}));

vi.mock("../../lib/orpc", () => ({
	orpc: {
		complete: { mutationOptions: () => ({ mutationFn: mocks.complete }) },
		create: { mutationOptions: () => ({ mutationFn: mocks.create }) },
		delete: { mutationOptions: () => ({ mutationFn: mocks.delete }) },
		list: {
			key: () => ["todo", "list"],
			queryOptions: ({ input }: { input: unknown }) => {
				mocks.listInput(input);
				return { queryFn: async () => mocks.todos.current, queryKey: ["todo", "list", input] };
			},
		},
	},
}));

const renderTodoList = () => {
	const queryClient = new QueryClient();
	return render(
		<QueryClientProvider client={queryClient}>
			<TodoList />
		</QueryClientProvider>
	);
};

describe("TodoList", () => {
	beforeEach(() => {
		mocks.active.current = { id: WORKSPACE_ID, name: "Home" };
		mocks.todos.current = [];
		vi.clearAllMocks();
	});

	afterEach(() => {
		cleanup();
	});

	it("shows the empty state once the todo list resolves", async () => {
		renderTodoList();

		await waitFor(() => expect(screen.getByText("No todos yet.")).toBeTruthy());
	});

	it("renders the add-todo form", () => {
		renderTodoList();

		expect(screen.getByPlaceholderText("What needs doing?")).toBeTruthy();
		expect(screen.getByText("Add")).toBeTruthy();
	});

	it("lists the todos of the active workspace", async () => {
		renderTodoList();

		await waitFor(() => expect(mocks.listInput).toHaveBeenCalledWith({ workspaceId: WORKSPACE_ID }));
	});

	it("sends the active workspace id with create, complete and delete", async () => {
		mocks.todos.current = [TODO];
		renderTodoList();

		fireEvent.change(screen.getByPlaceholderText("What needs doing?"), { target: { value: "Ship it" } });
		fireEvent.click(screen.getByText("Add"));
		fireEvent.click(await screen.findByText("Complete"));
		fireEvent.click(screen.getByText("Delete"));

		await waitFor(() => expect(mocks.delete).toHaveBeenCalled());
		expect(mocks.create.mock.calls[0]?.[0]).toEqual({ title: "Ship it", workspaceId: WORKSPACE_ID });
		expect(mocks.complete.mock.calls[0]?.[0]).toEqual({ id: TODO.id, workspaceId: WORKSPACE_ID });
		expect(mocks.delete.mock.calls[0]?.[0]).toEqual({ id: TODO.id, workspaceId: WORKSPACE_ID });
	});

	it("shows a prompt instead of the form when no workspace is active", () => {
		mocks.active.current = null;
		renderTodoList();

		expect(screen.getByText("Create or select a workspace to see its todos.")).toBeTruthy();
		expect(screen.queryByPlaceholderText("What needs doing?")).toBeNull();
	});
});
