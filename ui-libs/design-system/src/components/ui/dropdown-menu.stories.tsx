import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "./dropdown-menu";

const meta = { component: DropdownMenu, title: "Overlays/DropdownMenu" } satisfies Meta<typeof DropdownMenu>;

export default meta;

export const Default: StoryObj<typeof meta> = {
	render: () => (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">Actions</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent>
				<DropdownMenuLabel>User</DropdownMenuLabel>
				<DropdownMenuItem>Set role</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem>Ban</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	),
};
