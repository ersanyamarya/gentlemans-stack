import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { NumberFieldProps } from "./number-field";
import { NumberField } from "./number-field";

const meta = {
	args: { label: "Ban length (days)", min: 1, onChange: () => undefined, value: undefined },
	component: NumberField,
	title: "Inputs/NumberField",
} satisfies Meta<typeof NumberField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: NumberFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-80">
			<NumberField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: NumberFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const WithDescription: Story = { args: { description: "Leave empty for a permanent ban." }, render };
export const Invalid: Story = { args: { error: "Must be at least 1.", value: 0 }, render };
export const Disabled: Story = { args: { disabled: true, value: 7 }, render };
