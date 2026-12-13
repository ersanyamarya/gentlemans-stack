import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { ToggleFieldProps } from "./toggle-field";
import { ToggleField } from "./toggle-field";

const meta = {
	args: { description: "Signs out every other device.", label: "Revoke other sessions", onChange: () => undefined, value: false },
	component: ToggleField,
	title: "Inputs/ToggleField",
} satisfies Meta<typeof ToggleField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: ToggleFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-96">
			<ToggleField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: ToggleFieldProps) => <Controlled {...args} />;

export const Checkbox: Story = { render };
export const Switch: Story = { args: { control: "switch" }, render };
export const CheckboxCard: Story = { args: { card: true }, render };
export const SwitchCard: Story = { args: { card: true, control: "switch" }, render };
export const Invalid: Story = { args: { error: "You must accept." }, render };
export const Disabled: Story = { args: { disabled: true }, render };
