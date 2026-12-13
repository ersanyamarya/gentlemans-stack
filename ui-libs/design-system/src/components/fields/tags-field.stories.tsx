import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { TagsFieldProps } from "./tags-field";
import { TagsField } from "./tags-field";

const meta = {
	args: { label: "Labels", onChange: () => undefined, placeholder: "Type and press Enter", removeLabel: "Remove", value: [] },
	component: TagsField,
	title: "Inputs/TagsField",
} satisfies Meta<typeof TagsField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: TagsFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-80">
			<TagsField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: TagsFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const WithDescription: Story = { args: { description: "Press Enter or comma to add.", max: 5 }, render };
export const WithSuggestions: Story = { args: { suggestions: ["bug", "feature", "docs", "chore"] }, render };
export const Invalid: Story = { args: { error: "Add at least one label." }, render };
export const Disabled: Story = { args: { disabled: true, value: ["bug", "docs"] }, render };
