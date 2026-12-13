import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { DateTimeFieldProps } from "./date-time-field";
import { DateTimeField } from "./date-time-field";

const meta = {
	args: { label: "Ends at", onChange: () => undefined, placeholder: "Pick a day", timeLabel: "Time", value: undefined },
	component: DateTimeField,
	title: "Inputs/DateTimeField",
} satisfies Meta<typeof DateTimeField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: DateTimeFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-96">
			<DateTimeField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: DateTimeFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const Selected: Story = { args: { value: new Date(2026, 0, 15, 9, 30) }, render };
export const Invalid: Story = { args: { error: "Pick a date and time." }, render };
export const Disabled: Story = { args: { disabled: true }, render };
