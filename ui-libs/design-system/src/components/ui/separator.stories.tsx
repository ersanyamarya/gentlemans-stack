import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "./separator";

const meta = { component: Separator, title: "Display/Separator" } satisfies Meta<typeof Separator>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
	decorators: [
		(Story) => (
			<div className="w-64">
				<Story />
			</div>
		),
	],
};
export const Vertical: Story = {
	args: { orientation: "vertical" },
	decorators: [
		(Story) => (
			<div className="h-10">
				<Story />
			</div>
		),
	],
};
