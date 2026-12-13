import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useCallback, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { MultiSelectFieldProps } from "./multi-select-field";
import { MultiSelectField } from "./multi-select-field";

afterEach(cleanup);

const options = [
	{ label: "Apple", value: "a" },
	{ label: "Banana", value: "b" },
	{ label: "Cherry", value: "c" },
];

const Controlled = ({ initial = [], ...props }: Partial<MultiSelectFieldProps> & { initial?: string[] }) => {
	const [value, setValue] = useState(initial);
	const handleChange = useCallback((next: string[]) => setValue(next), []);

	return (
		<MultiSelectField
			emptyLabel="Nothing found"
			label="Fruit"
			onChange={handleChange}
			options={options}
			placeholder="Pick fruit"
			removeLabel="Remove"
			searchPlaceholder="Search fruit"
			value={value}
			{...props}
		/>
	);
};

const open = async () => {
	fireEvent.click(screen.getByRole("combobox"));
	await screen.findByPlaceholderText("Search fruit");
};

describe("MultiSelectField", () => {
	it("toggles options and shows them as chips", async () => {
		render(<Controlled />);
		await open();
		fireEvent.click(screen.getByText("Apple"));
		fireEvent.click(screen.getByText("Cherry"));
		expect(screen.getByRole("button", { name: "Remove Apple" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Remove Cherry" })).toBeTruthy();
		fireEvent.click(screen.getByText("Apple", { selector: "[cmdk-item]" }));
		await waitFor(() => expect(screen.queryByRole("button", { name: "Remove Apple" })).toBeNull());
	});

	it("removes a chip with its button", () => {
		render(<Controlled initial={["a", "b"]} />);
		fireEvent.click(screen.getByRole("button", { name: "Remove Banana" }));
		expect(screen.queryByRole("button", { name: "Remove Banana" })).toBeNull();
		expect(screen.getByRole("button", { name: "Remove Apple" })).toBeTruthy();
	});

	it("disables the unselected options at max", async () => {
		render(<Controlled initial={["a"]} max={1} />);
		await open();
		expect(screen.getByText("Banana", { selector: "[cmdk-item]" }).getAttribute("aria-disabled")).toBe("true");
		expect(screen.getByText("Apple", { selector: "[cmdk-item]" }).getAttribute("aria-disabled")).not.toBe("true");
	});

	it("renders the error", () => {
		render(<Controlled error="Pick at least one" />);
		expect(screen.getByText("Pick at least one")).toBeTruthy();
	});
});
