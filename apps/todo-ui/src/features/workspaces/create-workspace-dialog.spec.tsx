import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CreateWorkspaceDialog } from "./create-workspace-dialog";

const { create, setActiveId } = vi.hoisted(() => ({ create: vi.fn(), setActiveId: vi.fn() }));

vi.mock("../../lib/iam-orpc", () => ({
	iamClient: { workspaces: { create } },
	iamOrpc: { workspaces: { listMine: { key: () => ["mine"] } } },
}));

vi.mock("./active-workspace", () => ({ useActiveWorkspace: () => ({ setActiveId }) }));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

const renderDialog = (onOpenChange = vi.fn()) => {
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
			<CreateWorkspaceDialog onOpenChange={onOpenChange} open />
		</QueryClientProvider>
	);
	return onOpenChange;
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create" }));

describe("CreateWorkspaceDialog", () => {
	it("shows the required message for an empty name and does not create", async () => {
		renderDialog();
		submit();
		expect(await screen.findByText("This field is required.")).toBeTruthy();
		expect(create).not.toHaveBeenCalled();
	});

	it("shows the too-long message for a 101-character name", async () => {
		renderDialog();
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "x".repeat(101) } });
		expect(await screen.findByText("Use at most 100 characters.")).toBeTruthy();
		submit();
		await waitFor(() => expect(create).not.toHaveBeenCalled());
	});

	it("creates with the trimmed name, activates the new workspace and closes", async () => {
		create.mockResolvedValue({ id: "w1" });
		const onOpenChange = renderDialog();
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "  Team  " } });
		submit();
		await waitFor(() => expect(setActiveId).toHaveBeenCalledWith("w1"));
		expect(create.mock.calls[0]).toEqual([{ name: "Team" }, { context: { idempotencyKey: expect.any(String) } }]);
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});

	it("keeps the name and stays open when the server rejects", async () => {
		create.mockRejectedValue(new Error("boom"));
		const onOpenChange = renderDialog();
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Team" } });
		submit();
		await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
		expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Team");
		expect(onOpenChange).not.toHaveBeenCalled();
	});

	it("keeps the key for a retry of the same name and takes a new one for another name", async () => {
		create.mockRejectedValue(new Error("boom"));
		renderDialog();
		const name = screen.getByLabelText("Name");
		const keyOfCall = (index: number) => create.mock.calls[index]?.[1].context.idempotencyKey;

		fireEvent.change(name, { target: { value: "Team" } });
		submit();
		await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
		await waitFor(() => expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(false));
		submit();
		await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
		await waitFor(() => expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(false));
		fireEvent.change(name, { target: { value: "Crew" } });
		submit();
		await waitFor(() => expect(create).toHaveBeenCalledTimes(3));

		expect(keyOfCall(1)).toBe(keyOfCall(0));
		expect(keyOfCall(2)).not.toBe(keyOfCall(0));
	});
});
