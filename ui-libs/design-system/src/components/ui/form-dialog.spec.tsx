import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FormDialogProps } from "./form-dialog";
import { FormDialog } from "./form-dialog";

afterEach(cleanup);

const renderDialog = (props: Partial<FormDialogProps> = {}) =>
	render(
		<FormDialog
			description="Pick a name."
			onOpenChange={vi.fn()}
			onSubmit={vi.fn()}
			open
			pending={false}
			submitLabel="Create"
			title="Create workspace"
			{...props}
		>
			<input aria-label="Name" />
		</FormDialog>
	);

describe("FormDialog", () => {
	it("renders the title, description and fields", () => {
		renderDialog();
		expect(screen.getByRole("dialog", { name: "Create workspace" })).toBeTruthy();
		expect(screen.getByText("Pick a name.")).toBeTruthy();
		expect(screen.getByLabelText("Name")).toBeTruthy();
	});

	it("calls onSubmit when the form is submitted", () => {
		const onSubmit = vi.fn();
		renderDialog({ onSubmit });
		fireEvent.click(screen.getByRole("button", { name: "Create" }));
		expect(onSubmit).toHaveBeenCalledTimes(1);
	});

	it("disables the submit button and marks it busy while pending", () => {
		renderDialog({ pending: true });
		const button = screen.getByRole("button", { name: "Create" }) as HTMLButtonElement;
		expect(button.disabled).toBe(true);
		expect(button.getAttribute("aria-busy")).toBe("true");
	});

	it("reports onOpenChange(false) from the close button", () => {
		const onOpenChange = vi.fn();
		renderDialog({ onOpenChange });
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		expect(onOpenChange).toHaveBeenCalledWith(false);
	});

	it("opens from the trigger", () => {
		const onOpenChange = vi.fn();
		renderDialog({ onOpenChange, open: false, trigger: <button type="button">Open</button> });
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		expect(onOpenChange).toHaveBeenCalledWith(true);
	});
});
