import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ToggleFieldProps } from "./toggle-field";
import { ToggleField } from "./toggle-field";

afterEach(cleanup);

const renderToggle = (props: Partial<ToggleFieldProps> = {}) =>
	render(<ToggleField label="Revoke other sessions" onChange={vi.fn()} value={false} {...props} />);

describe("ToggleField", () => {
	it("flips a checkbox", () => {
		const onChange = vi.fn();
		renderToggle({ onChange });
		fireEvent.click(screen.getByRole("checkbox", { name: "Revoke other sessions" }));
		expect(onChange).toHaveBeenCalledWith(true);
	});

	it("flips a switch off again", () => {
		const onChange = vi.fn();
		renderToggle({ control: "switch", onChange, value: true });
		const toggle = screen.getByRole("switch", { name: "Revoke other sessions" });
		expect(toggle.getAttribute("aria-checked")).toBe("true");
		fireEvent.click(toggle);
		expect(onChange).toHaveBeenCalledWith(false);
	});

	it("shows the description and error and links them to the control", () => {
		renderToggle({ description: "Signs out every other device.", error: "Required" });
		const checkbox = screen.getByRole("checkbox");
		expect(screen.getByText("Signs out every other device.")).toBeTruthy();
		expect(screen.getByText("Required")).toBeTruthy();
		expect(checkbox.getAttribute("aria-invalid")).toBe("true");
		expect((checkbox.getAttribute("aria-describedby") ?? "").split(" ")).toHaveLength(2);
	});

	it("keeps the whole card clickable through the label", () => {
		const onChange = vi.fn();
		renderToggle({ card: true, control: "switch", description: "Hint", onChange });
		fireEvent.click(screen.getByText("Revoke other sessions"));
		expect(onChange).toHaveBeenCalledWith(true);
	});

	it("is disabled when asked", () => {
		renderToggle({ disabled: true });
		expect((screen.getByRole("checkbox") as HTMLButtonElement).disabled).toBe(true);
	});
});
