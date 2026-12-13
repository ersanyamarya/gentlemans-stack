import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { ComboboxProps } from "./combobox";
import { Combobox } from "./combobox";

const options = ["Berlin", "London", "Madrid", "Paris", "Rome", "Vienna", "Warsaw"].map((label) => ({
	label,
	value: label.toLowerCase(),
}));

const meta = {
	args: {
		emptyText: "No city found.",
		onValueChange: () => undefined,
		options,
		placeholder: "Pick a city",
		searchPlaceholder: "Search cities",
		value: "",
	},
	component: Combobox,
	title: "Inputs/Combobox",
} satisfies Meta<typeof Combobox>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: ComboboxProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-64">
			<Combobox {...args} onValueChange={setValue} value={value} />
		</div>
	);
};

const render = (args: ComboboxProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const Selected: Story = { args: { value: "paris" }, render };
export const Disabled: Story = { args: { disabled: true }, render };
