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
	workspaceId: "507f1f77bcf86cd799439022",
};

const mocks = vi.hoisted(() => ({
	active: { current: null as { id: string; name: string } | null },
	complete: vi.fn(async (input: unknown) => input),
	create: vi.fn(async (input: unknown) => input),
	delete: vi.fn(async (input: unknown) => input),
	cursor: { current: undefined as string | undefined },
	listInput: vi.fn(),
	nextTodos: { current: [] as unknown[] },
	todos: { current: [] as unknown[] },
}));

vi.mock("../workspaces/active-workspace", () => ({
	useActiveWorkspace: () => ({ active: mocks.active.current, isLoading: false, setActiveId: vi.fn(), workspaces: [] }),
}));

vi.mock("../../lib/auth-client", () => ({ authClient: { useSession: () => ({ data: { user: { id: "u2" } } }) } }));

vi.mock("../../lib/iam-orpc", () => ({
	iamOrpc: {
		members: {
			list: {
				queryOptions: () => ({
					queryFn: async () => [
						{ email: "a@example.com", name: "Ada Admin", role: "admin", userId: "u1" },
						{ email: "m@example.com", name: "Me Member", role: "member", userId: "u2" },
					],
					queryKey: ["members"],
				}),
			},
		},
	},
}));

vi.mock("../../lib/orpc", () => ({
	todoClient: { create: mocks.create },
	orpc: {
		complete: { mutationOptions: () => ({ mutationFn: mocks.complete }) },
		delete: { mutationOptions: () => ({ mutationFn: mocks.delete }) },
		list: {
			key: () => ["todo", "list"],
			infiniteOptions: ({ input, ...options }: { input: (cursor?: string) => unknown }) => ({
				...options,
				queryFn: ({ pageParam }: { pageParam?: string }) => {
					mocks.listInput(input(pageParam));
					return Promise.resolve(
						pageParam ? { items: mocks.nextTodos.current } : { items: mocks.todos.current, nextCursor: mocks.cursor.current }
					);
				},
				queryKey: ["todo", "list"],
			}),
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
		mocks.cursor.current = undefined;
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

		await waitFor(() => expect(mocks.listInput).toHaveBeenCalledWith({ cursor: undefined, workspaceId: WORKSPACE_ID }));
		expect(screen.queryByText("Load more")).toBeNull();
	});

	it("adds the next page below the first", async () => {
		mocks.todos.current = [TODO];
		mocks.cursor.current = TODO.id;
		mocks.nextTodos.current = [{ ...TODO, id: "507f1f77bcf86cd799439010", title: "Older" }];
		renderTodoList();

		fireEvent.click(await screen.findByText("Load more"));

		await screen.findByText("Older");
		expect(screen.getByText("Write plan")).toBeTruthy();
		expect(mocks.listInput).toHaveBeenLastCalledWith({ cursor: TODO.id, workspaceId: WORKSPACE_ID });
		expect(screen.queryByText("Load more")).toBeNull();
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

	it("reuses the idempotency key for a failed create and takes a new one after success", async () => {
		mocks.create.mockRejectedValueOnce(new Error("offline"));
		renderTodoList();
		const submit = async (calls: number) => {
			fireEvent.change(screen.getByPlaceholderText("What needs doing?"), { target: { value: "Ship it" } });
			fireEvent.click(screen.getByText("Add"));
			await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(calls));
			await waitFor(() => expect(screen.getByText("Add").closest("button")?.disabled).toBe(false));
		};

		await submit(1);
		await submit(2);
		await submit(3);

		const keys = mocks.create.mock.calls.map((args) => (args as unknown[])[1]);
		expect(keys[1]).toEqual(keys[0]);
		expect(keys[2]).not.toEqual(keys[1]);
	});

	it("shows a prompt instead of the form when no workspace is active", () => {
		mocks.active.current = null;
		renderTodoList();

		expect(screen.getByText("Create or select a workspace to see its todos.")).toBeTruthy();
		expect(screen.queryByPlaceholderText("What needs doing?")).toBeNull();
	});

	it("shows who added each todo: a member's name, you, or a former member", async () => {
		mocks.todos.current = [
			TODO,
			{ ...TODO, id: "507f1f77bcf86cd799439012", ownerId: "u2", title: "Mine" },
			{ ...TODO, id: "507f1f77bcf86cd799439013", ownerId: "gone", title: "Orphan" },
		];
		renderTodoList();

		expect(await screen.findByText("Added by Ada Admin")).toBeTruthy();
		expect(screen.getByText("Added by you")).toBeTruthy();
		expect(screen.getByText("Added by a former member")).toBeTruthy();
	});
});
