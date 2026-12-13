import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SelectFieldProps } from "./select-field";
import { resolveSelectVariant, SelectField } from "./select-field";

afterEach(cleanup);

const makeOptions = (count: number) =>
	Array.from({ length: count }, (_, index) => ({ label: `Option ${index + 1}`, value: `v${index + 1}` }));

const renderField = (props: Partial<SelectFieldProps> & { count: number }) => {
	const { count, ...rest } = props;
	return render(
		<SelectField
			emptyText="Nothing"
			label="Role"
			onChange={vi.fn()}
			options={makeOptions(count)}
			placeholder="Choose"
			searchPlaceholder="Search"
			value=""
			{...rest}
		/>
	);
};

describe("resolveSelectVariant", () => {
	it("picks radio up to 3, select for 4 and 5, combobox from 6", () => {
		expect([1, 3, 4, 5, 6, 8].map((count) => resolveSelectVariant(count))).toEqual([
			"radio",
			"radio",
			"select",
			"select",
			"combobox",
			"combobox",
		]);
	});

	it("honours an explicit variant", () => {
		expect(resolveSelectVariant(2, "select")).toBe("select");
		expect(resolveSelectVariant(9, "radio")).toBe("radio");
	});
});

describe("SelectField", () => {
	it("renders a radio group named by the label for 3 options and reports the pick", () => {
		const onChange = vi.fn();
		renderField({ count: 3, onChange });
		expect(screen.getByRole("radiogroup", { name: "Role" })).toBeTruthy();
		fireEvent.click(screen.getByRole("radio", { name: "Option 2" }));
		expect(onChange).toHaveBeenCalledWith("v2");
	});

	it("renders a select trigger for 4 options, with the placeholder while empty", () => {
		renderField({ count: 4 });
		const trigger = screen.getByRole("combobox", { name: "Role" });
		expect(trigger.textContent).toContain("Choose");
		expect(screen.queryByRole("radiogroup")).toBeNull();
	});

	it("renders a searchable combobox for 6 options and reports the pick", async () => {
		const onChange = vi.fn();
		renderField({ count: 6, onChange });
		fireEvent.click(screen.getByRole("combobox", { name: "Role" }));
		fireEvent.click(await screen.findByText("Option 4"));
		expect(onChange).toHaveBeenCalledWith("v4");
		await waitFor(() => expect(screen.getByRole("combobox", { name: "Role" }).getAttribute("aria-expanded")).toBe("false"));
	});

	it("picks from a native select and reports the value", () => {
		const onChange = vi.fn();
		renderField({ count: 4, onChange });
		fireEvent.change(screen.getByRole("combobox", { name: "Role" }), { target: { value: "v3" } });
		expect(onChange).toHaveBeenCalledWith("v3");
	});

	it("lets variant override the option count", () => {
		renderField({ count: 2, variant: "select" });
		expect(screen.getByRole("combobox", { name: "Role" })).toBeTruthy();
		expect(screen.queryByRole("radiogroup")).toBeNull();
	});

	it("shows the error and marks the control invalid, for radio and select", () => {
		renderField({ count: 2, error: "Pick one" });
		expect(screen.getByText("Pick one")).toBeTruthy();
		expect(screen.getByRole("radiogroup").getAttribute("aria-invalid")).toBe("true");
		cleanup();
		renderField({ count: 5, error: "Pick one" });
		expect(screen.getByRole("combobox", { name: "Role" }).getAttribute("aria-invalid")).toBe("true");
	});

	it("keeps an accessible name when the label is hidden", () => {
		renderField({ count: 5, hideLabel: true });
		expect(screen.getByRole("combobox", { name: "Role" })).toBeTruthy();
	});
});
