import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { PasswordFieldProps } from "./password-field";
import { PasswordField } from "./password-field";

const meta = {
	args: {
		label: "Password",
		onChange: () => undefined,
		value: "",
		visibilityLabels: { hide: "Hide password", show: "Show password" },
	},
	component: PasswordField,
	title: "Inputs/PasswordField",
} satisfies Meta<typeof PasswordField>;

export default meta;

type Story = StoryObj<typeof meta>;

const Controlled = (args: PasswordFieldProps) => {
	const [value, setValue] = useState(args.value);

	return (
		<div className="w-80">
			<PasswordField {...args} onChange={setValue} value={value} />
		</div>
	);
};

const render = (args: PasswordFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const WithDescription: Story = { args: { description: "At least 8 characters." }, render };
export const Invalid: Story = { args: { error: "Password is too short." }, render };
export const Disabled: Story = { args: { disabled: true, value: "secret" }, render };
