import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Combobox } from "./combobox";

afterEach(cleanup);

const options = [
	{ label: "Apple", value: "a" },
	{ label: "Banana", value: "b" },
	{ label: "Cherry", value: "c" },
];

const renderCombobox = (onValueChange = vi.fn(), value = "") =>
	render(
		<Combobox
			aria-label="Fruit"
			emptyText="Nothing found"
			onValueChange={onValueChange}
			options={options}
			placeholder="Pick a fruit"
			searchPlaceholder="Search fruit"
			value={value}
		/>
	);

describe("Combobox", () => {
	it("shows the placeholder, then the selected label", () => {
		renderCombobox();
		expect(screen.getByRole("combobox").textContent).toContain("Pick a fruit");
		cleanup();
		renderCombobox(vi.fn(), "b");
		expect(screen.getByRole("combobox").textContent).toContain("Banana");
	});

	it("opens, filters, picks an option and closes", async () => {
		const onValueChange = vi.fn();
		renderCombobox(onValueChange);
		const trigger = screen.getByRole("combobox");
		expect(trigger.getAttribute("aria-expanded")).toBe("false");

		fireEvent.click(trigger);
		const search = await screen.findByPlaceholderText("Search fruit");
		expect(trigger.getAttribute("aria-expanded")).toBe("true");

		fireEvent.change(search, { target: { value: "ban" } });
		await waitFor(() => expect(screen.queryByText("Apple")).toBeNull());

		fireEvent.click(screen.getByText("Banana"));
		expect(onValueChange).toHaveBeenCalledWith("b");
		await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("false"));
	});

	it("shows the empty text when nothing matches", async () => {
		renderCombobox();
		fireEvent.click(screen.getByRole("combobox"));
		fireEvent.change(await screen.findByPlaceholderText("Search fruit"), { target: { value: "zzz" } });
		expect(await screen.findByText("Nothing found")).toBeTruthy();
	});
});
