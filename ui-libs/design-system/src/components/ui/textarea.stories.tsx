import type { Meta, StoryObj } from "@storybook/react-vite";
import { Textarea } from "./textarea";

const meta = { args: { placeholder: "Tell us more" }, component: Textarea, title: "Inputs/Textarea" } satisfies Meta<
	typeof Textarea
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const Invalid: Story = { args: { "aria-invalid": true } };
