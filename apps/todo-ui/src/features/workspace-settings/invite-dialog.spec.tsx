import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InviteDialog } from "./invite-dialog";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("../../lib/iam-orpc", () => ({
	iamOrpc: {
		invitations: {
			create: { mutationOptions: (options: object) => ({ ...options, mutationFn: create }) },
			key: () => ["invitations"],
		},
	},
}));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

const renderDialog = () =>
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
			<InviteDialog onOpenChange={vi.fn()} open workspaceId="w1" />
		</QueryClientProvider>
	);

const made = (email: string, role = "member") => ({ email, role, token: `token-${email}` });
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create invite links" }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("InviteDialog", () => {
	it("invites several people with their own roles and lists every link", async () => {
		create.mockImplementation((input: { email: string; role: string }) => Promise.resolve(made(input.email, input.role)));
		renderDialog();
		type("Email 1", "ada@example.com");
		fireEvent.click(screen.getByRole("button", { name: "Add another" }));
		type("Email 2", "grace@example.com");
		type("Role 2", "admin");
		submit();
		expect(await screen.findByText("Invite links ready")).toBeTruthy();
		expect(create).toHaveBeenCalledTimes(2);
		expect(create.mock.calls.map(([input]) => input)).toEqual([
			{ email: "ada@example.com", role: "member", workspaceId: "w1" },
			{ email: "grace@example.com", role: "admin", workspaceId: "w1" },
		]);
		expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(2);
	});

	it("flags a duplicate email on its row and does not invite", async () => {
		renderDialog();
		type("Email 1", "ada@example.com");
		fireEvent.click(screen.getByRole("button", { name: "Add another" }));
		type("Email 2", "ADA@example.com");
		submit();
		expect(await screen.findByText("This email is already in the list.")).toBeTruthy();
		expect(create).not.toHaveBeenCalled();
	});

	it("keeps only the rows that failed, so a retry does not invite the others twice", async () => {
		create.mockImplementation((input: { email: string }) =>
			input.email === "bad@example.com" ? Promise.reject(new Error("boom")) : Promise.resolve(made(input.email))
		);
		renderDialog();
		type("Email 1", "ok@example.com");
		fireEvent.click(screen.getByRole("button", { name: "Add another" }));
		type("Email 2", "bad@example.com");
		submit();
		await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(screen.queryByLabelText("Email 2")).toBeNull());
		expect((screen.getByLabelText("Email 1") as HTMLInputElement).value).toBe("bad@example.com");
		expect(screen.queryByText("Invite links ready")).toBeNull();
	});
});
