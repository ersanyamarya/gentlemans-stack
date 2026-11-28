import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionButton } from "./action-button";

const confirm = { cancelLabel: "Cancel", confirmLabel: "Yes", description: "Sure?", title: "Remove?" };

afterEach(cleanup);

describe("ActionButton", () => {
	it("is pending while the action runs, then calls onDone with the result", async () => {
		let resolve: (value: string) => void = () => undefined;
		const onAction = vi.fn(
			() =>
				new Promise<string>((r) => {
					resolve = r;
				})
		);
		const onDone = vi.fn();
		render(
			<ActionButton onAction={onAction} onDone={onDone}>
				Save
			</ActionButton>
		);
		const button = screen.getByRole("button", { name: "Save" });

		fireEvent.click(button);
		fireEvent.click(button);
		expect((button as HTMLButtonElement).disabled).toBe(true);
		expect(button.getAttribute("aria-busy")).toBe("true");
		expect(onAction).toHaveBeenCalledTimes(1);

		resolve("ok");
		await waitFor(() => expect(onDone).toHaveBeenCalledWith("ok"));
		expect((button as HTMLButtonElement).disabled).toBe(false);
	});

	it("calls onError when the action rejects and does not throw", async () => {
		const error = new Error("boom");
		const onError = vi.fn();
		const rejects = () => Promise.reject(error);
		render(
			<ActionButton onAction={rejects} onError={onError}>
				Save
			</ActionButton>
		);
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
		expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false);
	});

	it("asks first when confirm is set and runs only after confirming", async () => {
		const onAction = vi.fn().mockResolvedValue(undefined);
		render(
			<ActionButton confirm={confirm} onAction={onAction}>
				Remove
			</ActionButton>
		);
		fireEvent.click(screen.getByRole("button", { name: "Remove" }));
		expect(onAction).not.toHaveBeenCalled();
		fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
		await waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
	});

	it("does not run when the confirm dialog is cancelled", async () => {
		const onAction = vi.fn();
		render(
			<ActionButton confirm={confirm} onAction={onAction}>
				Remove
			</ActionButton>
		);
		fireEvent.click(screen.getByRole("button", { name: "Remove" }));
		fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
		expect(onAction).not.toHaveBeenCalled();
	});

	it("shows an externally driven pending state without an action", () => {
		render(
			<ActionButton pending type="submit">
				Create
			</ActionButton>
		);
		expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(true);
	});
});
