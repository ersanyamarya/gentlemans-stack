import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { DateFieldProps } from "./date-field";
import { DateField } from "./date-field";

const meta = {
	args: { label: "Expires on", onChange: () => undefined, placeholder: "Pick a day", value: undefined },
	component: DateField,
	title: "Inputs/DateField",
} satisfies Meta<typeof DateField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: DateFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-72">
			<DateField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: DateFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const Selected: Story = { args: { value: new Date(2026, 0, 15) }, render };
export const WithRange: Story = {
	args: { fromDate: new Date(2026, 0, 10), toDate: new Date(2026, 0, 20), value: new Date(2026, 0, 15) },
	render,
};
export const Invalid: Story = { args: { error: "Pick a date." }, render };
export const Disabled: Story = { args: { disabled: true }, render };
