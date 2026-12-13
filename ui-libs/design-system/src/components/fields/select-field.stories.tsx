import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { SelectFieldProps } from "./select-field";
import { SelectField } from "./select-field";

const makeOptions = (count: number) =>
	["Admin", "Editor", "Member", "Viewer", "Guest", "Billing", "Support", "Auditor"]
		.slice(0, count)
		.map((label) => ({ label, value: label.toLowerCase() }));

const meta = {
	args: {
		emptyText: "No role found.",
		label: "Role",
		onChange: () => undefined,
		options: makeOptions(3),
		placeholder: "Choose a role",
		searchPlaceholder: "Search roles",
		value: "",
	},
	component: SelectField,
	title: "Inputs/SelectField",
} satisfies Meta<typeof SelectField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: SelectFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-72">
			<SelectField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: SelectFieldProps) => <Controlled {...args} />;

export const AutoThreeOptions: Story = { render };
export const AutoFiveOptions: Story = { args: { options: makeOptions(5) }, render };
export const AutoEightOptions: Story = { args: { options: makeOptions(8) }, render };
export const Radio: Story = { args: { options: makeOptions(8), variant: "radio" }, render };
export const Select: Story = { args: { variant: "select" }, render };
export const Combobox: Story = { args: { variant: "combobox" }, render };
export const Invalid: Story = { args: { description: "Decides what they can edit.", error: "Pick a role." }, render };
export const HiddenLabel: Story = { args: { hideLabel: true, options: makeOptions(5) }, render };
