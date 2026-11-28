import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodoList } from "./todo-list";

vi.mock("../../lib/orpc", () => {
	const noopMutation = () => ({
		mutationFn: async (input: unknown) => input,
	});

	return {
		orpc: {
			complete: { mutationOptions: noopMutation },
			create: { mutationOptions: noopMutation },
			delete: { mutationOptions: noopMutation },
			list: {
				key: () => ["todo", "list"],
				queryOptions: () => ({ queryFn: async () => [], queryKey: ["todo", "list"] }),
			},
		},
	};
});

const renderTodoList = () => {
	const queryClient = new QueryClient();
	return render(
		<QueryClientProvider client={queryClient}>
			<TodoList />
		</QueryClientProvider>
	);
};

describe("TodoList", () => {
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
});
