import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "./checkbox";
import { Label } from "./label";

const meta = { component: Checkbox, title: "Inputs/Checkbox" } satisfies Meta<typeof Checkbox>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: (args) => (
		<div className="flex items-center gap-2">
			<Checkbox id="terms" {...args} />
			<Label htmlFor="terms">Accept the terms</Label>
		</div>
	),
};
export const Checked: Story = { args: { defaultChecked: true }, render: Default.render };
export const Disabled: Story = { args: { disabled: true }, render: Default.render };
export const Invalid: Story = { args: { "aria-invalid": true }, render: Default.render };
