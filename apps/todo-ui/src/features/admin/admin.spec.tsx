import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { overwriteGetLocale } from "../../paraglide/runtime.js";
import { UsersTable } from "./users-table";

const auth = vi.hoisted(() => ({ createUser: vi.fn(), listUsers: vi.fn() }));

vi.mock("../../lib/auth-client", () => ({
	authClient: {
		admin: { createUser: auth.createUser, listUsers: auth.listUsers },
		useSession: () => ({ data: { user: { id: "me" } } }),
	},
}));

const EMAIL_HEADER = /^Email/u;

const user = (n: number, extra: Record<string, unknown> = {}) => ({
	banned: false,
	createdAt: "2026-11-01T10:00:00Z",
	email: `user${n}@example.com`,
	id: `id${n}`,
	name: `User ${n}`,
	role: "user",
	...extra,
});
const page = (users: unknown[], total = users.length) => ({ data: { total, users }, error: null });

const lastQuery = () => auth.listUsers.mock.calls.at(-1)?.[0].query;

const renderTable = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<UsersTable />
		</QueryClientProvider>
	);

afterEach(() => {
	vi.clearAllMocks();
	cleanup();
	overwriteGetLocale(() => "en");
});

describe("UsersTable", () => {
	it("lists users with role and banned badges", async () => {
		auth.listUsers.mockResolvedValue(page([user(1, { role: "admin" }), user(2, { banned: true })]));
		renderTable();

		await screen.findByText("user1@example.com");
		expect(screen.getByText("admin")).toBeTruthy();
		expect(screen.getAllByText("Banned").length).toBeGreaterThan(0);
		expect(lastQuery()).toMatchObject({ limit: 10, offset: 0, sortBy: "createdAt", sortDirection: "desc" });
	});

	it("searches by email after a pause and resets to the first page", async () => {
		auth.listUsers.mockResolvedValue(page([user(1)]));
		renderTable();
		await screen.findByText("user1@example.com");

		fireEvent.change(screen.getByLabelText("Search by email"), { target: { value: "sam" } });

		await waitFor(() =>
			expect(lastQuery()).toMatchObject({ searchField: "email", searchOperator: "contains", searchValue: "sam" })
		);
	});

	it("filters by role and by banned", async () => {
		auth.listUsers.mockResolvedValue(page([user(1)]));
		renderTable();
		await screen.findByText("user1@example.com");

		fireEvent.change(screen.getByLabelText("Filter users"), { target: { value: "admin" } });
		await waitFor(() => expect(lastQuery()).toMatchObject({ filterField: "role", filterValue: "admin" }));

		fireEvent.change(screen.getByLabelText("Filter users"), { target: { value: "banned" } });
		await waitFor(() => expect(lastQuery()).toMatchObject({ filterField: "banned", filterValue: true }));
	});

	it("sorts by a column and flips the direction on a second click", async () => {
		auth.listUsers.mockResolvedValue(page([user(1)]));
		renderTable();
		await screen.findByText("user1@example.com");

		fireEvent.click(screen.getByRole("button", { name: "Email" }));
		await waitFor(() => expect(lastQuery()).toMatchObject({ sortBy: "email", sortDirection: "asc" }));

		fireEvent.click(screen.getByRole("button", { name: EMAIL_HEADER }));
		await waitFor(() => expect(lastQuery()).toMatchObject({ sortBy: "email", sortDirection: "desc" }));
	});

	it("pages with next and previous", async () => {
		auth.listUsers.mockResolvedValue(page([user(1)], 25));
		renderTable();
		await screen.findByText("Page 1 of 3 · 25 users");
		expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(true);

		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		await waitFor(() => expect(lastQuery()).toMatchObject({ offset: 10 }));

		fireEvent.click(screen.getByRole("button", { name: "Previous" }));
		await waitFor(() => expect(lastQuery()).toMatchObject({ offset: 0 }));
	});

	it("shows an error state", async () => {
		auth.listUsers.mockResolvedValue({ data: null, error: { message: "nope" } });
		renderTable();

		expect(await screen.findByText("Could not load the users.")).toBeTruthy();
	});

	it("renders in German", async () => {
		overwriteGetLocale(() => "de");
		auth.listUsers.mockResolvedValue(page([user(1)]));
		renderTable();

		expect(await screen.findByText("Seite 1 von 1 · 1 Nutzer")).toBeTruthy();
	});
});

describe("CreateUserDialog", () => {
	it("creates a user with the chosen role and refreshes the list", async () => {
		auth.listUsers.mockResolvedValue(page([user(1)]));
		auth.createUser.mockResolvedValue({ data: { user: user(9) }, error: null });
		renderTable();
		await screen.findByText("user1@example.com");

		fireEvent.click(screen.getByRole("button", { name: "Create user" }));
		fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "New Person" } });
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-enough-1" } });
		fireEvent.click(screen.getByRole("radio", { name: "admin" }));
		fireEvent.click(screen.getByRole("button", { name: "Create" }));

		await waitFor(() =>
			expect(auth.createUser).toHaveBeenCalledWith({
				email: "new@example.com",
				name: "New Person",
				password: "long-enough-1",
				role: "admin",
			})
		);
		await waitFor(() => expect(auth.listUsers.mock.calls.length).toBeGreaterThan(1));
	});

	it("shows an error when IAM refuses", async () => {
		auth.listUsers.mockResolvedValue(page([user(1)]));
		auth.createUser.mockResolvedValue({ data: null, error: { message: "exists" } });
		renderTable();
		await screen.findByText("user1@example.com");

		fireEvent.click(screen.getByRole("button", { name: "Create user" }));
		fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Dup" } });
		fireEvent.change(screen.getByLabelText("Email"), { target: { value: "dup@example.com" } });
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-enough-1" } });
		fireEvent.click(screen.getByRole("button", { name: "Create" }));

		expect(await screen.findByText("Could not create the user. The email may already be in use.")).toBeTruthy();
	});
});
