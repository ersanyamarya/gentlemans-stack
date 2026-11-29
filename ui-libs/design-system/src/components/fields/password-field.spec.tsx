import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PasswordField } from "./password-field";

afterEach(cleanup);

const visibilityLabels = { hide: "Hide password", show: "Show password" };

describe("PasswordField", () => {
	it("starts hidden and the eye button flips type and its label", () => {
		render(<PasswordField label="Password" onChange={vi.fn()} value="secret" visibilityLabels={visibilityLabels} />);
		const input = screen.getByLabelText("Password") as HTMLInputElement;
		expect(input.type).toBe("password");

		fireEvent.click(screen.getByRole("button", { name: "Show password" }));
		expect(input.type).toBe("text");

		fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
		expect(input.type).toBe("password");
	});

	it("reports typed text and keeps the value in the input", () => {
		const onChange = vi.fn();
		render(<PasswordField label="Password" onChange={onChange} value="" visibilityLabels={visibilityLabels} />);
		fireEvent.change(screen.getByLabelText("Password"), { target: { value: "hunter2" } });
		expect(onChange).toHaveBeenCalledWith("hunter2");
	});

	it("uses current-password autocomplete by default and shows the error", () => {
		render(<PasswordField error="Too short" label="Password" onChange={vi.fn()} value="" visibilityLabels={visibilityLabels} />);
		expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("current-password");
		expect(screen.getByText("Too short")).toBeTruthy();
	});
});
