import type { Meta, StoryObj } from "@storybook/react-vite";
import { InboxIcon } from "lucide-react";
import { Button } from "./button";
import { EmptyState } from "./empty-state";

const meta = { component: EmptyState, tags: ["autodocs"], title: "Display/EmptyState" } satisfies Meta<typeof EmptyState>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { title: "No todos yet" } };
export const WithDescription: Story = { args: { description: "Add your first todo to get started.", title: "No todos yet" } };
export const WithIconAndAction: Story = {
	args: {
		action: <Button size="sm">Add todo</Button>,
		description: "Add your first todo to get started.",
		icon: <InboxIcon />,
		title: "No todos yet",
	},
};
