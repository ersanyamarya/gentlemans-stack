import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "./input";

const meta = { args: { placeholder: "Email" }, component: Input, title: "Inputs/Input" } satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const Password: Story = { args: { placeholder: "Password", type: "password" } };
export const Invalid: Story = { args: { "aria-invalid": true } };
