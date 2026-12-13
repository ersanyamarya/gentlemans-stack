import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { TextFieldProps } from "./text-field";
import { TextField } from "./text-field";

const meta = {
	args: { label: "Name", onChange: () => undefined, value: "" },
	component: TextField,
	title: "Inputs/TextField",
} satisfies Meta<typeof TextField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: TextFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-80">
			<TextField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: TextFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const WithDescription: Story = { args: { description: "Shown to other members." }, render };
export const Invalid: Story = { args: { error: "Name is required." }, render };
export const Disabled: Story = { args: { disabled: true, value: "Ada Lovelace" }, render };
export const Multiline: Story = { args: { label: "Bio", maxLength: 500 }, render };
export const WithCounter: Story = { args: { counter: true, label: "Bio", maxLength: 280, value: "Backend engineer." }, render };
