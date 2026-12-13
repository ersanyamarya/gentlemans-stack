import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfirmDialogProps } from "./confirm-dialog";
import { ConfirmDialog } from "./confirm-dialog";

afterEach(cleanup);

const base: ConfirmDialogProps = {
	cancelLabel: "Cancel",
	confirmLabel: "Delete",
	description: "This cannot be undone.",
	onConfirm: vi.fn(),
	onOpenChange: vi.fn(),
	open: true,
	title: "Delete workspace?",
};

describe("ConfirmDialog", () => {
	it("runs onConfirm once and cancels with onOpenChange(false)", async () => {
		const onConfirm = vi.fn();
		const onOpenChange = vi.fn();
		render(<ConfirmDialog {...base} onConfirm={onConfirm} onOpenChange={onOpenChange} />);
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});

	it("keeps confirm disabled until the typed text matches", () => {
		const onConfirm = vi.fn();
		render(<ConfirmDialog {...base} onConfirm={onConfirm} typeToConfirm={{ label: "Type the name", value: "Acme" }} />);
		const confirm = screen.getByRole("button", { name: "Delete" }) as HTMLButtonElement;
		expect(confirm.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Type the name"), { target: { value: "Acm" } });
		expect(confirm.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Type the name"), { target: { value: "Acme" } });
		expect(confirm.disabled).toBe(false);
	});

	it("shows pending while onConfirm runs", async () => {
		let resolve: () => void = () => undefined;
		const onConfirm = () =>
			new Promise<void>((r) => {
				resolve = r;
			});
		render(<ConfirmDialog {...base} onConfirm={onConfirm} />);
		const confirm = screen.getByRole("button", { name: "Delete" });
		fireEvent.click(confirm);
		await waitFor(() => expect(confirm.getAttribute("aria-busy")).toBe("true"));
		resolve();
		await waitFor(() => expect(confirm.getAttribute("aria-busy")).toBeNull());
	});

	it("clears the typed text when it is closed and reopened", () => {
		const props = { ...base, typeToConfirm: { label: "Type the name", value: "Acme" } };
		const { rerender } = render(<ConfirmDialog {...props} />);
		fireEvent.change(screen.getByLabelText("Type the name"), { target: { value: "Acme" } });
		rerender(<ConfirmDialog {...props} open={false} />);
		rerender(<ConfirmDialog {...props} open />);
		expect((screen.getByLabelText("Type the name") as HTMLInputElement).value).toBe("");
	});
});
