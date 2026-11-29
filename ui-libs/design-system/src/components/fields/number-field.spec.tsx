import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NumberField } from "./number-field";

afterEach(cleanup);

describe("NumberField", () => {
	it("reports a number, not a string", () => {
		const onChange = vi.fn();
		render(<NumberField label="Days" onChange={onChange} value={undefined} />);
		fireEvent.change(screen.getByLabelText("Days"), { target: { value: "7" } });
		expect(onChange).toHaveBeenCalledWith(7);
	});

	it("reports undefined, not 0, when cleared", () => {
		const onChange = vi.fn();
		render(<NumberField label="Days" onChange={onChange} value={7} />);
		fireEvent.change(screen.getByLabelText("Days"), { target: { value: "" } });
		expect(onChange).toHaveBeenCalledWith(undefined);
	});

	it("passes min, max and step through and shows the error", () => {
		render(<NumberField error="Too low" label="Days" max={30} min={1} onChange={vi.fn()} step={1} value={0} />);
		const input = screen.getByLabelText("Days");
		expect(input.getAttribute("min")).toBe("1");
		expect(input.getAttribute("max")).toBe("30");
		expect(input.getAttribute("step")).toBe("1");
		expect(screen.getByText("Too low")).toBeTruthy();
	});
});
