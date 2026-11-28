import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount } from "./avatar";

const meta = { component: Avatar, title: "Display/Avatar" } satisfies Meta<typeof Avatar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: (args) => (
		<Avatar {...args}>
			<AvatarFallback>SA</AvatarFallback>
		</Avatar>
	),
};
export const Sizes: Story = {
	render: () => (
		<div className="flex items-center gap-3">
			{(["sm", "default", "lg"] as const).map((size) => (
				<Avatar key={size} size={size}>
					<AvatarFallback>SA</AvatarFallback>
				</Avatar>
			))}
		</div>
	),
};
export const WithBadge: Story = {
	render: () => (
		<Avatar>
			<AvatarFallback>SA</AvatarFallback>
			<AvatarBadge />
		</Avatar>
	),
};
export const Group: Story = {
	render: () => (
		<AvatarGroup>
			<Avatar>
				<AvatarFallback>SA</AvatarFallback>
			</Avatar>
			<Avatar>
				<AvatarFallback>JM</AvatarFallback>
			</Avatar>
			<AvatarGroupCount>+3</AvatarGroupCount>
		</AvatarGroup>
	),
};
