import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { MultiSelectFieldProps } from "./multi-select-field";
import { MultiSelectField } from "./multi-select-field";

const meta = {
	args: {
		emptyLabel: "No role found.",
		label: "Roles",
		onChange: () => undefined,
		options: ["Admin", "Editor", "Member", "Viewer", "Guest"].map((label) => ({ label, value: label.toLowerCase() })),
		placeholder: "Choose roles",
		removeLabel: "Remove",
		searchPlaceholder: "Search roles",
		value: [],
	},
	component: MultiSelectField,
	title: "Inputs/MultiSelectField",
} satisfies Meta<typeof MultiSelectField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: MultiSelectFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-80">
			<MultiSelectField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: MultiSelectFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const WithDescription: Story = { args: { description: "Pick every role that applies.", max: 3 }, render };
export const Invalid: Story = { args: { error: "Pick at least one role.", value: [] }, render };
export const Disabled: Story = { args: { disabled: true, value: ["admin", "editor"] }, render };
